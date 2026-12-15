import {calculateDC,integer} from './rules.mjs';

export function infusionPairingIssue(infusions){
  const names=new Set(infusions.map(t=>t.en));
  const fistOnly=infusions.find(t=>t.body?.includes('只有使用念拳塑形注能'));
  if(fistOnly&&!names.has('Kinetic Fist'))return `${fistOnly.name}须与念拳塑形注能一起使用`;
  if(names.has('Grappling Infusion')&&!['Cloud','Deadly Earth','Wall','Maelstrom'].some(en=>names.has(en))){
    return '擒获注能须搭配云形、死地、筑墙或大涡流';
  }
  return '';
}

export function infusionResolution(infusions,state,stats,level,input,sound=false){
  const zero=infusions.some(t=>t.en==='Empty Infusion');
  const emptyBonus=zero?1+Number(level>=7)+Number(level>=15):0;
  const half=input.halfDamage==='on'&&infusions.some(t=>t.en.toLowerCase()==='dazzling infusion');
  const maelstrom=infusions.some(t=>t.en==='Maelstrom');
  const rows=infusions.map(t=>{
    const empty=t.en==='Empty Infusion';
    const extra=empty||(maelstrom&&t.en==='Grappling Infusion');
    const role=extra?'附加性质注能':t.kind==='form'?'塑形注能':'性质注能';
    const label=`${role} · ${t.name}`;
    if(empty)return {line:`${label} · 无独立豁免；本次念袭 DC +${emptyBonus}，伤害为 0。命中时，判定注能能否影响目标视为已造成伤害。`};
    const saveText=(t.save??'').split(/\s+你/)[0].trim();
    if(!saveText||/^(?:无|否)$/.test(saveText))return {line:`${label} · ${saveText?'无豁免':'豁免见正文'}`};
    try{
      const element=input[t.kind+'Element'];
      const selectedElement=t.elements.includes(element)?element:undefined;
      const other=integer(input.extraDC??0,-99,99,'注能 DC 修正')+emptyBonus+Number(sound)+(half&&t.en.toLowerCase()==='dazzling infusion'?2:0);
      const result=calculateDC({talent:t,stats:{...stats,level},state,focusLevel:stats.level,selectedElement,other});
      const optional=saveText.match(/^无\s*或\s*(反射|意志|强韧)/);
      const save={id:t.id,name:t.name,kind:t.kind,save:saveText,...result,...(optional?{optionalType:optional[1]}:{})};
      return {save,line:`${label} · DC ${save.dc}（${save.attribute}） · ${saveText}`};
    }catch(error){return {error,line:`${label} · ${error.message}`};}
  });
  return {rows,zero,half};
}
