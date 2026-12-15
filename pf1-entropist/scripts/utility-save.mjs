const types={'强韧':'fort','反射':'ref','意志':'will'};
const manualUtilitySaves=new Set([
  'Fast Fall','Force Gloves','Magnetic Chain','Pitfall','Quivering Defense',
  'Roiling Flesh','Undead Grip','Writhing Bodies',
]);

export function saveType(text){
  if(/或|任选|见(?:正文|说明|下文)/.test(text))return null;
  const matches=Object.keys(types).filter(label=>text.includes(label));
  return matches.length===1?types[matches[0]]:null;
}

export function standardSave(talent){
  const save=talent.save?.normalize('NFKC').trim();
  if(manualUtilitySaves.has(talent.en)||!save)return null;
  if(!/^(?:强韧|反射|意志)[\s,]*(?:通过则(?:无效|减半|部分生效)|不信)$/.test(save))return null;
  return save;
}

export function utilitySave(talent,dc){
  const save=talent.kind==='utility'&&standardSave(talent);
  if(!save)return null;
  return {id:talent.id,name:talent.name,kind:talent.kind,save,dc};
}
