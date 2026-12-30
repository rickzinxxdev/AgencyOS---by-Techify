import type { Express } from 'express';
import { randomUUID } from 'node:crypto';
import { copilotServices, authenticateCopilot, canReadModule, CopilotError, formatCopilotError, type AgencyIdentity } from './copilotAuth.js';
import { AREA_COLLECTIONS, COLLECTION_MODULE, OPERATIONS_GUIDE, safeAgencyRow, chooseArea, type CopilotArea } from './copilotKnowledge.js';
import { registerCopilotMailRoutes } from './copilotMail.js';
import { GoogleGenAI } from '@google/genai';
import {
  willSystemPrompt, willDraftEmailSystem, willChat,
  estimateTokens, estimateTurnTokens,
  checkAndReserveWillTokens, debitWillTokens, getWillTokenBalance, recordWillAudit,
  type WillMessage, type WillTokenBalance,
} from './willClient.js';
import { hermesAvailability } from './hermesConnector.js';
import { gerarDocumentoEmpresa } from './empresaDocumento.js';

type ChatItem={role:'user'|'assistant';content:string;createdAt:string};
const isText=(value:unknown,max:number)=>typeof value==='string'?value.trim().slice(0,max):'';
const areas=new Set(Object.keys(AREA_COLLECTIONS));
const contextCache=new Map<string,{until:number;value:Awaited<ReturnType<typeof readAgencySnapshot>>}>();
const CONTEXT_TTL_MS=60_000;


async function readAgencySnapshot(id:AgencyIdentity,focus:CopilotArea){
 const {db}=copilotServices();
 const selected=AREA_COLLECTIONS[focus].filter(name=>canReadModule(id,COLLECTION_MODULE[name]));
 const sections:Record<string,{visible:number;limited:boolean;records:Record<string,unknown>[]}>={};
 await Promise.all(selected.map(async(name)=>{
  // Read no more than 12 documents per collection and expose at most 8.
  // Counts are samples, not totals for large collections.
  const results=await db.collection('users/'+id.ownerUid+'/'+name).limit(12).get();
  const rows=results.docs.slice(0,8).map(doc=>safeAgencyRow({id:doc.id,...doc.data()}));
  sections[name]={visible:results.size,limited:results.size===12,records:rows};
 }));
 return {agencyName:id.agencyName,focus,observedAt:new Date().toISOString(),
  scope:id.ownerUid===id.uid?'proprio_workspace':'workspace_autorizado',
  recordsAreSamples:true,sections};
}
async function agencySnapshot(id:AgencyIdentity,focus:CopilotArea){
 const allowed=AREA_COLLECTIONS[focus].filter(c=>canReadModule(id,COLLECTION_MODULE[c]));
 const key=JSON.stringify([id.ownerUid,id.uid,id.role,focus,allowed]);
 const existing=contextCache.get(key);
 if(existing&&existing.until>Date.now())return existing.value;
 const value=await readAgencySnapshot(id,focus);
 if(contextCache.size>150)contextCache.clear();
 contextCache.set(key,{until:Date.now()+CONTEXT_TTL_MS,value});
 return value;
}

function roleMessages(records:ChatItem[],text:string):WillMessage[]{
 return [...records.slice(-12).map(m=>({role:m.role,content:m.content.slice(0,1800)})),
  {role:'user',content:text.slice(0,2200)}];
}

// Um turno com o Will: reserva a cota de tokens da empresa ANTES de
// chamar o runtime, chama o Will, debita o estimado da resposta e
// registra a auditoria (só metadados — nunca o conteúdo). A cota é por
// empresa (workspace), não por pessoa: os funcionários compartilham a
// cota da empresa. Se a cota acabou, joga 429 e não debita nada.
async function runWillTurn(
  db:ReturnType<typeof copilotServices>['db'],
  user:AgencyIdentity,
  system:string,
  conversation:WillMessage[],
  auditAction:string,
  threadId?:string,
):Promise<{text:string;tokens:{used:number;limit:number;estimatedThisTurn:number;resetsAt:string}}> {
  const estimatedIn=estimateTurnTokens(system,conversation,'');
  let balance:WillTokenBalance;
  try{
    balance=await checkAndReserveWillTokens(db,user.ownerUid,estimatedIn);
  }catch(e){
    if(e instanceof CopilotError&&e.status===429){
      await recordWillAudit(db,{action:'will.quota_exhausted',actorUid:user.uid,
        workspaceUid:user.ownerUid,threadId,tokensEstimated:estimatedIn});
    }
    throw e;
  }
  const response=await willChat(system,conversation);
  const estimatedOut=estimateTokens(response.text);
  await debitWillTokens(db,user.ownerUid,estimatedOut);
  await recordWillAudit(db,{action:auditAction,actorUid:user.uid,
    workspaceUid:user.ownerUid,threadId,tokensEstimated:estimatedIn+estimatedOut});
  return {text:response.text,tokens:{
    used:balance.used+estimatedOut,
    limit:balance.limit,
    estimatedThisTurn:estimatedIn+estimatedOut,
    resetsAt:balance.resetsAt,
  }};
}
async function modelAnswer(system:string,conversation:{role:string;content:string}[],maxTokens=1250){
 const key=process.env.GEMINI_API_KEY||'';
 if(key){
  try{
   const gemini=new GoogleGenAI({apiKey:key});
   const response=await gemini.models.generateContent({
    model:process.env.COPILOT_GEMINI_MODEL||'gemini-3.8-flash',
    contents:conversation.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),
    config:{systemInstruction:system,temperature:0.35,maxOutputTokens:maxTokens},
   });
   if(response.text?.trim())return {text:response.text.trim(),provider:'Gemini'};
  }catch(error){console.warn('Copilot Gemini unavailable',error instanceof Error?error.name:'provider-error');}
 }
 const groq=process.env.GROQ_API_KEY;
 if(groq){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),20000);
  try{
   const response=await fetch('https://api.groq.com/openai/v1/chat/completions',{
    method:'POST',signal:controller.signal,
    headers:{Authorization:'Bearer '+groq,'Content-Type':'application/json'},
    body:JSON.stringify({
     model:process.env.COPILOT_GROQ_MODEL||'llama-3.3-70b-versatile',
     messages:[{role:'system',content:system},...conversation],
     max_tokens:Math.max(1600,maxTokens),temperature:0.35,
    }),
   });
   if(response.ok){
    const value:any=await response.json();
    const text=value?.choices?.[0]?.message?.content;
    if(typeof text==='string'&&text.trim())return {text:text.trim(),provider:'Groq'};
   }else console.warn('Copilot Groq failed with status',response.status);
  }catch(error){console.warn('Copilot Groq unavailable',error instanceof Error?error.name:'provider-error');}
  finally{clearTimeout(timeout);}
 }
 throw new CopilotError(503,'O Will não está respondendo agora. Tente de novo em instantes.');
}
// Account-scoped usage budget shared by chat and empresa-documento.
// Transaction prevents concurrent requests from bypassing the per-day cap
// across serverless instances.
async function consumeDailyBudget(user:AgencyIdentity){
 const {db}=copilotServices();
 const date=new Date().toISOString().slice(0,10).replace(/-/g,'');
 const meter=db.doc('copilotUsage/'+user.uid+'/days/'+date);
 await db.runTransaction(async tx=>{
  const previous=await tx.get(meter);
  const used=Number(previous.data()?.questions||0);
  const max=Number(process.env.COPILOT_DAILY_QUESTION_LIMIT||80);
  if(used>=Math.max(5,Math.min(300,max)))
   throw new CopilotError(429,'Você atingiu o limite diário de perguntas da IA. Tente novamente amanhã.');
  tx.set(meter,{questions:used+1,workspaceUid:user.ownerUid,updatedAt:new Date().toISOString()});
 });
}
export function registerAgencyCopilotRoutes(app:Express){
 registerCopilotMailRoutes(app);
 app.get('/api/copilot/engines',async(req,res)=>{
  try{const user=await authenticateCopilot(req.headers.authorization);res.set('Cache-Control','private, no-store');
   res.json({defaultEngine:'standard',hermes:hermesAvailability(user)});
  }catch(e){formatCopilotError(res,e);}
 });
 app.get('/api/copilot/will/balance',async(req,res)=>{
  try{
   const user=await authenticateCopilot(req.headers.authorization);
   const {db}=copilotServices();
   res.set('Cache-Control','private, no-store');
   res.json(await getWillTokenBalance(db,user.ownerUid));
  }catch(e){formatCopilotError(res,e);}
 });

 app.get('/api/copilot/threads',async(req,res)=>{
  try{
   const user=await authenticateCopilot(req.headers.authorization);
   const snap=await copilotServices().db.collection('copilotThreads/'+user.uid+'/threads')
    .orderBy('updatedAt','desc').limit(30).get();
   res.json({threads:snap.docs.map(d=>({id:d.id,title:String(d.data().title||'Conversa').slice(0,80),
    updatedAt:d.data().updatedAt||null}))});
  }catch(e){formatCopilotError(res,e);}
 });
 app.get('/api/copilot/threads/:id',async(req,res)=>{
  try{
   const user=await authenticateCopilot(req.headers.authorization);
   if(!/^[a-f0-9-]{36}$/.test(req.params.id))throw new CopilotError(400,'Conversa inválida.');
   const doc=await copilotServices().db.doc('copilotThreads/'+user.uid+'/threads/'+req.params.id).get();
   if(!doc.exists)throw new CopilotError(404,'Conversa não encontrada.');
   if(doc.data()?.workspaceUid!==user.ownerUid)throw new CopilotError(403,'Esta conversa pertence a outro workspace.');
   res.json({messages:(doc.data()?.messages||[]).slice(-40),id:doc.id});
  }catch(e){formatCopilotError(res,e);}
 });
 app.delete('/api/copilot/threads/:id',async(req,res)=>{
  try{
   const user=await authenticateCopilot(req.headers.authorization);
   if(!/^[a-f0-9-]{36}$/.test(req.params.id))throw new CopilotError(400,'Conversa inválida.');
   const ref=copilotServices().db.doc('copilotThreads/'+user.uid+'/threads/'+req.params.id);
   const item=await ref.get();
   if(item.exists&&item.data()?.workspaceUid!==user.ownerUid)throw new CopilotError(403,'Conversa de outro workspace.');
   await ref.delete();res.json({success:true});
  }catch(e){formatCopilotError(res,e);}
 });
 app.get('/api/copilot/context',async(req,res)=>{
  try{
   const user=await authenticateCopilot(req.headers.authorization);
   const focus=String(req.query.focus||'overview');
   if(!areas.has(focus))throw new CopilotError(400,'Área não reconhecida.');
   res.set('Cache-Control','private, no-store');
   const data=await agencySnapshot(user,focus as CopilotArea);
   res.json({snapshot:data,knowledgeAreas:OPERATIONS_GUIDE.areas.filter(a=>
    canReadModule(user,a.id)),canCreateTasks:canReadModule(user,'kanban')});
  }catch(e){formatCopilotError(res,e);}
 });
 app.post('/api/copilot/chat',async(req,res)=>{
  try{
   const user=await authenticateCopilot(req.headers.authorization);
   const prompt=isText(req.body?.message,2000);
   if(!prompt)throw new CopilotError(400,'Escreva sua pergunta.');
   const focus=areas.has(req.body?.focus)?req.body.focus as CopilotArea:chooseArea(prompt);
   const threadId=req.body?.threadId;
   if(threadId!==undefined && (typeof threadId!=='string'||!/^[a-f0-9-]{36}$/.test(threadId)))
    throw new CopilotError(400,'Identificador da conversa inválido.');
   const {db}=copilotServices();
   await consumeDailyBudget(user);
   const id=threadId||randomUUID(),ref=db.doc('copilotThreads/'+user.uid+'/threads/'+id);
   const old=await ref.get();
   if(old.exists && old.data()?.workspaceUid!==user.ownerUid)
    throw new CopilotError(403,'Conversa não autorizada.');
   const history:ChatItem[]=Array.isArray(old.data()?.messages)?
    old.data()!.messages.filter((m:any)=>['user','assistant'].includes(m.role)&&typeof m.content==='string').slice(-18):[];
   const snapshot=await agencySnapshot(user,focus);
   const system=willSystemPrompt(user,snapshot);
   const conversation=roleMessages(history,prompt);
   const result=await runWillTurn(db,user,system,conversation,'will.chat',id);
   const now=new Date().toISOString();
   const messages=[...history,{role:'user',content:prompt,createdAt:now},
    {role:'assistant',content:result.text,createdAt:now}].slice(-40);
   await ref.set({workspaceUid:user.ownerUid,authorUid:user.uid,
    title:old.data()?.title||prompt.slice(0,64),
    messages,engine:'will',createdAt:old.data()?.createdAt||now,updatedAt:now}, {merge:true});
   res.set('Cache-Control','private, no-store');
   res.json({threadId:id,reply:result.text,
    focus,observedCollections:Object.keys(snapshot.sections),observedAt:snapshot.observedAt,
    tokens:result.tokens});
  }catch(e){formatCopilotError(res,e);}
 });
 app.post('/api/copilot/draft-email',async(req,res)=>{
  try{
   const user=await authenticateCopilot(req.headers.authorization);
   const purpose=isText(req.body?.purpose,1000),recipient=isText(req.body?.recipient,120);
   if(!purpose)throw new CopilotError(400,'Descreva o objetivo do e-mail.');
   const {db}=copilotServices();
   const system=willDraftEmailSystem(user);
   const conversation:WillMessage[]=[{role:'user',
    content:'Objetivo: '+purpose+'\nDestinatário (se fornecido): '+recipient}];
   const result=await runWillTurn(db,user,system,conversation,'will.draft_email');
   res.json({draft:result.text,tokens:result.tokens});
  }catch(e){formatCopilotError(res,e);}
 });
 // Documento por empresa: geração real (Gemini→Groq), nasce rascunho,
 // exige confirm:true e audita no mesmo padrão de /tasks. A gravação na
 // tela Empresas é local nesta etapa; aprovação humana antes de uso externo.
 app.post('/api/copilot/empresa-documento',async(req,res)=>{
  try{
   const result=await gerarDocumentoEmpresa({
    authenticate:authenticateCopilot,
    modelAnswer:(system,conversation)=>modelAnswer(system,conversation,2200),
    consumeDailyBudget,
    audit:async(entry)=>{
     const ref=copilotServices().db.collection('copilotActionAudit').doc();
     await ref.set(entry);
     return ref.id;
    },
   },req.headers.authorization,req.body);
   res.set('Cache-Control','private, no-store');
   res.json(result);
  }catch(e){formatCopilotError(res,e);}
 });
 app.post('/api/copilot/tasks',async(req,res)=>{
  try{
   const user=await authenticateCopilot(req.headers.authorization);
   if(!canReadModule(user,'kanban'))throw new CopilotError(403,'Você não possui autorização para criar tarefas.');
   if(req.body?.confirm!==true)throw new CopilotError(400,'A tarefa precisa ser confirmada.');
   const title=isText(req.body?.title,120),description=isText(req.body?.description,800);
   if(!title)throw new CopilotError(400,'Dê um título à tarefa.');
   const priority=['Baixa','Média','Alta'].includes(req.body?.priority)?req.body.priority:'Média';
   const {db}=copilotServices();
   const ref=db.collection('users/'+user.ownerUid+'/tasks').doc();
   const audit=db.collection('copilotActionAudit').doc();
   const batch=db.batch(),now=new Date().toISOString();
   batch.set(ref,{id:ref.id,title,description,client:'',status:'Backlog',priority,
    createdAt:now,createdByUid:user.uid});
   batch.set(audit,{action:'task.created',actorUid:user.uid,workspaceUid:user.ownerUid,
    targetId:ref.id,createdAt:now});
   await batch.commit();
   res.json({success:true,id:ref.id});
  }catch(e){formatCopilotError(res,e);}
 });
}
