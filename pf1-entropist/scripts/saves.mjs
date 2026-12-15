import {ID,assert} from './rules.mjs';
import {escapeHTML as escape} from './adapter.mjs';

const pending=new Set();
import {saveType} from './utility-save.mjs';
export {saveType,utilitySave} from './utility-save.mjs';

export function saveOutcome(save,roll){
  const total=roll.total;
  assert(Number.isFinite(total),'PF1 未返回有效的豁免骰结果');
  const natural=roll.isStatic||roll.isNonRoll?null:roll.natural;
  const success=natural===20||(natural!==1&&total>=save.dc);
  const stop=success&&save.kind==='form'&&/通过(?:则)?无效|成功(?:则)?无效|negates/i.test(save.save);
  return {success,stop,total};
}

export function targetSnapshots(tokens){
  const targets=new Map();
  for(const token of tokens??[]){
    const document=token.document??token;
    if(document.actor&&document.uuid)targets.set(document.uuid,{uuid:document.uuid,name:token.name??document.name});
  }
  return [...targets.values()];
}

export function saveControls(saves,targets,prompt='根据命中、范围和法术抗力确认需要豁免的目标，然后按顺序投掷。'){
  if(!saves.length)return '';
  if(!targets.length)return '<p>调用前选定目标可生成逐目标豁免按钮。</p>';
  return `<p>${escape(prompt)}</p>${targets.map(target=>`<p>${escape(target.name)} <button type="button" data-entropist-save="${escape(target.uuid)}">投掷下一项豁免</button> <button type="button" data-entropist-alternative hidden></button></p>`).join('')}`;
}

export function nextSave(saves,records){
  for(let index=0;index<saves.length;index++){
    const record=records.find(result=>result.index===index);
    if(!record)return {index,save:saves[index]};
    if(record.stop)return {stopped:true};
  }
  return {complete:true};
}

function progress(message,uuid){
  const {saves}=message.getFlag(ID,'defense')??{};
  const records=Array.from(game.messages??[]).filter(entry=>entry.isContentVisible!==false).map(entry=>entry.getFlag(ID,'saveResult')).filter(result=>result?.message===message.id&&result.target===uuid);
  return nextSave(saves??[],records);
}

export async function rollTargetSave(message,uuid,alternative=false,expectedIndex){
  assert(message.isContentVisible!==false,'没有查看该组合卡的权限');
  const data=message.getFlag(ID,'defense');
  assert(data?.targets?.some(target=>target.uuid===uuid),'目标不在这张组合卡上');
  const key=`${message.id}:${uuid}`;
  assert(!pending.has(key),'该目标正在投掷豁免');
  pending.add(key);
  try{
    const {save,index}=progress(message,uuid);
    if(!save||(expectedIndex!==undefined&&index!==expectedIndex))return;
    const target=await fromUuid(uuid);
    assert(target?.actor?.isOwner,'请由 GM 或目标角色的拥有者投掷豁免');
    const type=saveType(save.optionalType??save.save);
    assert(!alternative||save.optionalType||(!type&&save.kind==='form'),'当前豁免没有此结算选项');
    let result,outcome,label;
    if(type&&!alternative){
      result=await target.actor.rollSavingThrow(type,{dc:save.dc,token:target,chatMessage:false,skipDialog:true});
      if(!result)return;
      const raw=result.rolls?.[0];
      assert(raw,'PF1 未返回豁免骰');
      const roll=typeof raw==='string'?Roll.fromJSON(raw):Roll.fromData(raw);
      outcome=saveOutcome(save,roll);
      label=outcome.stop?'通过，忽略本次念袭':outcome.success?'通过':'失败';
    }else{
      outcome={manual:true,stop:alternative&&!type};
      label=type?'此目标无需此项豁免':outcome.stop?'按正文结算，念袭无效':'已按正文结算，继续';
      result={speaker:ChatMessage.getSpeaker({actor:target.actor,token:target}),content:''};
    }
    if(progress(message,uuid).index!==index)return;
    const recipients=new Set(message.whisper??[]);
    if(recipients.size&&!message.blind&&message.author?.id)recipients.add(message.author.id);
    result.whisper=[...recipients];
    result.blind=!!message.blind;
    result.content+=`<p>${escape(save.name)} · DC ${save.dc} · ${label}</p>`;
    result.flags??={};
    result.flags[ID]={saveResult:{message:message.id,target:uuid,index,...outcome}};
    return await ChatMessage.create(result);
  }finally{pending.delete(key);}
}

export function bindSaveCard(message,html){
  const root=html instanceof HTMLElement?html:html[0];
  for(const button of root?.querySelectorAll('[data-entropist-save]')??[]){
    const uuid=button.dataset.entropistSave;
    const other=button.parentElement.querySelector('[data-entropist-alternative]');
    let index;
    const refresh=()=>{
      const status=progress(message,uuid);
      index=status.index;
      const save=status.save,type=save&&saveType(save.optionalType??save.save);
      button.disabled=!status.save;
      button.textContent=status.stopped?'塑形豁免通过，念袭无效':status.complete?'豁免已结算':type?`投掷 ${save.name}（DC ${save.dc}）`:`${save.name} · 按正文结算后继续`;
      if(other){
        other.hidden=!(save?.optionalType||save&&!type&&save.kind==='form');
        other.disabled=other.hidden;
        other.textContent=save?.optionalType?'此目标无需此项豁免':'按正文结算，念袭无效';
      }
    };
    refresh();
    const act=async alternative=>{
      button.disabled=true;
      if(other)other.disabled=true;
      try{await rollTargetSave(message,uuid,alternative,index);}
      catch(error){ui.notifications.error(error.message);}
      finally{refresh();}
    };
    button.onclick=()=>act(false);
    if(other)other.onclick=()=>act(true);
  }
}
