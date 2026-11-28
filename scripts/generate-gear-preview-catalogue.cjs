'use strict';
// Independent review: compatible with checkpoint GearSetCatalogItem shape.
function compileCatalogue(input) {
  const careers = new Set(['ARCHMAGE','BLACK_GUARD','BLACK_ORC','BRIGHT_WIZARD','CHOPPA','CHOSEN','DISCIPLE_OF_KHAINE','ENGINEER','IRON_BREAKER','KNIGHT_OF_THE_BLAZING_SUN','MAGUS','MARAUDER','RUNE_PRIEST','SHADOW_WARRIOR','SHAMAN','SLAYER','SORCERER','SQUIG_HERDER','SWORD_MASTER','WARRIOR_PRIEST','WHITE_LION','WITCH_ELF','WITCH_HUNTER','ZEALOT']);
  const armourSlots = new Set(['BACK','BELT','BODY','BOOTS','GLOVES','HELM','SHOULDER']);
  const weaponSlots = new Set(['MAIN_HAND','OFF_HAND','EITHER_HAND','RANGED_WEAPON']);
  const require = (ok, message) => { if (!ok) throw new Error(message); };
  const isId = v => typeof v === 'string' && v.length > 0;
  const isLevel = v => Number.isInteger(v) && v >= 0;
  require(careers.has(input.career), 'Unknown career');
  require(typeof input.sourceRevision === 'string' && input.sourceRevision.trim(), 'Source revision is required');
  require(['authorised-export','killboard-api'].includes(input.source), 'Unrecognised source');
  require(input.complete === true, 'Incomplete source: both streams must be complete');
  require(typeof input.generatedAt === 'string' && Number.isFinite(Date.parse(input.generatedAt)), 'Invalid generatedAt');
  function normalize(rows, slots) {
    require(Array.isArray(rows), 'Expected source rows');
    const unique = new Map(), setDefinitions = new Map();
    for (const raw of rows) {
      require(raw && isId(raw.id) && typeof raw.name === 'string' && slots.has(raw.slot), 'Invalid item identity or slot');
      if (slots === weaponSlots) require(typeof raw.type === 'string' && raw.type.length > 0, 'Missing weapon type: ' + raw.id);
      require(raw.modelId === null || (Number.isInteger(raw.modelId) && raw.modelId >= 0), 'Invalid modelId: ' + raw.id);
      require(Array.isArray(raw.careerRestriction) && raw.careerRestriction.every(c => careers.has(c)), 'Invalid career restrictions: ' + raw.id);
      require(!raw.careerRestriction.length || raw.careerRestriction.includes(input.career), 'Incompatible career: ' + raw.id);
      require(Array.isArray(raw.raceRestriction) && raw.raceRestriction.every(c => typeof c === 'string'), 'Invalid race restrictions: ' + raw.id);
      require(raw.itemLevel == null || isLevel(raw.itemLevel), 'Invalid item level: ' + raw.id);
      require(raw.levelRequirement == null || isLevel(raw.levelRequirement), 'Invalid level requirement: ' + raw.id);
      let itemSet = null;
      if (raw.itemSet != null) {
        const s = raw.itemSet;
        require(isId(s.id) && typeof s.name === 'string' && isLevel(s.level) && Array.isArray(s.items) && s.items.every(x => x && isId(x.id)), 'Invalid set: ' + raw.id);
        itemSet = {id:s.id,name:s.name,level:s.level,items:[...new Set(s.items.map(x=>x.id))].map(id=>({id}))};
        require(itemSet.items.some(x=>x.id === raw.id), 'Item absent from its own set: ' + raw.id);
        // Check membership irrespective of source ordering, but retain the source order for consumers.
        const signature = JSON.stringify([s.name,s.level,itemSet.items.map(x=>x.id).sort()]);
        require(!setDefinitions.has(s.id) || setDefinitions.get(s.id) === signature, 'Conflicting set membership: ' + s.id);
        setDefinitions.set(s.id, signature);
      }
      const row = {id:raw.id,name:raw.name,type:raw.type??null,slot:raw.slot,modelId:raw.modelId,levelRequirement:raw.levelRequirement??null,itemLevel:raw.itemLevel??null,careerRestriction:[...new Set(raw.careerRestriction)].sort(),raceRestriction:[...new Set(raw.raceRestriction)].sort(),itemSet};
      require(!unique.has(row.id) || JSON.stringify(unique.get(row.id)) === JSON.stringify(row), 'Conflicting duplicate item: ' + row.id);
      if (!unique.has(row.id)) unique.set(row.id,row);
    }
    return [...unique.values()];
  }
  const armour = normalize(input.armor, armourSlots);
  const weapons = normalize(input.weapons, weaponSlots);
  // Keep all rows for compatibility with existing selectors, including standalone helms/cloaks.
  // Do not assume that every set member is an armour slot or career-compatible.
  return {schemaVersion:1,source:input.source,sourceRevision:input.sourceRevision,generatedAt:input.generatedAt,career:input.career,complete:true,counts:{armor:armour.length,weapons:weapons.length,armorSets:new Set(armour.flatMap(x=>x.itemSet?[x.itemSet.id]:[])).size},armor:armour,weapons};
}
function selfTest() {
  const base={id:'1',name:'Fixture body',slot:'BODY',modelId:123,levelRequirement:10,itemLevel:10,careerRestriction:['IRON_BREAKER'],raceRestriction:[],itemSet:{id:'S',name:'Fixture sparse set',level:10,items:[{id:'1'},{id:'2'},{id:'3'}]}};
  const input={career:'IRON_BREAKER',source:'authorised-export',sourceRevision:'fixture',generatedAt:'2026-01-01T00:00:00Z',complete:true,armor:[base,{...base,id:'2',slot:'BOOTS'},{...base,id:'3',slot:'BELT',modelId:null},base],weapons:[{...base,id:'4',name:'Fixture ranged',type:'BOW',slot:'RANGED_WEAPON',itemSet:null}]};
  const out=compileCatalogue(input);
  let checks=0;
  function assert(ok){if(!ok)throw new Error('Self-test assertion '+(checks+1)+' failed');checks++;}
  function rejects(v){let caught=false;try{compileCatalogue(v)}catch{caught=true}assert(caught);}
  assert(out.armor.length===3 && out.counts.armorSets===1);
  assert(out.armor[2].modelId===null);
  assert(out.weapons[0].slot==='RANGED_WEAPON');
  assert(out.weapons[0].type==='BOW');
  assert(out.armor[0].itemSet.items.length===3);
  assert(JSON.stringify(out)===JSON.stringify(compileCatalogue(input)));
  rejects({...input,complete:false});
  rejects({...input,career:'CHOSEN'});
  rejects({...input,armor:[base,{...base,modelId:999}]});
  rejects({...input,armor:[{...base,slot:'MAIN_HAND'}]});
  rejects({...input,armor:[{...base,itemSet:{...base.itemSet,items:[{id:'2'}]}}]});
  rejects({...input,sourceRevision:''});
  rejects({...input,weapons:[{...input.weapons[0],modelId:'bad'}]});
  return checks;
}

const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');
const ENDPOINT = 'https://production-api.waremu.com/graphql';
const ARMOR = ['BACK','BELT','BODY','BOOTS','GLOVES','HELM','SHOULDER'];
const WEAPONS = ['MAIN_HAND','OFF_HAND','EITHER_HAND','RANGED_WEAPON'];
// The authorized public-catalogue census observed at least 3,850 armor and 764
// held-item rows for a playable career. Treat much smaller "complete" streams
// as an upstream/filter anomaly rather than publishing a silently truncated file.
const MIN_ARMOR_ROWS = 3000;
const MIN_WEAPON_ROWS = 500;
const QUERY = `query GearPreviewCatalogueExport($slots:[EquipSlot!]!,$career:Career!,$first:Int!,$after:String) {
  items(where:{slot:{in:$slots}},usableByCareer:$career,first:$first,after:$after) {
    nodes { id name type slot modelId levelRequirement itemLevel careerRestriction raceRestriction itemSet { id name level items { id } } }
    pageInfo { hasNextPage endCursor }
  }
}`;
async function capture(career, revision) {
  // Validate input before issuing a request; one career, sequential pages, no automatic retries.
  compileCatalogue({career,sourceRevision:revision,source:'killboard-api',generatedAt:new Date().toISOString(),complete:true,armor:[],weapons:[]});
  let requests=0;
  async function stream(slots) {
    const rows=[], cursors=new Set();
    let after=null;
    for(let page=1;page<=100;page++) {
      if(requests) await sleep(1000);
      requests++;
      const response=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:QUERY,variables:{slots,career,first:50,after}}),signal:AbortSignal.timeout(30000)});
      if(!response.ok) throw new Error('HTTP '+response.status+'; stopped without retry');
      const body=await response.json();
      const data=body.data?.items;
      if(body.errors?.length || !Array.isArray(data?.nodes) || typeof data.pageInfo?.hasNextPage!=='boolean') throw new Error('Invalid GraphQL page: '+JSON.stringify(body.errors??[]));
      if(data.nodes.length>50) throw new Error('API returned more than 50 rows');
      rows.push(...data.nodes);
      console.error(career+' '+slots[0]+' page '+page+' ('+rows.length+' rows)');
      if(!data.pageInfo.hasNextPage) return rows;
      const cursor=data.pageInfo.endCursor;
      if(typeof cursor!=='string'||!cursor||cursors.has(cursor)||!data.nodes.length) throw new Error('Invalid or repeated cursor');
      cursors.add(cursor);after=cursor;
    }
    throw new Error('Incomplete catalogue after 100 pages');
  }
  const armor=await stream(ARMOR);
  const weapons=await stream(WEAPONS);
  if(armor.length<MIN_ARMOR_ROWS||weapons.length<MIN_WEAPON_ROWS) throw new Error('Suspiciously small '+career+' catalogue ('+armor.length+' armor, '+weapons.length+' weapons); no snapshot was written');
  return {career,sourceRevision:revision,source:'killboard-api',generatedAt:new Date().toISOString(),complete:true,armor,weapons};
}
async function main() {
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--self-test'){console.log(selfTest()+' checks passed');return;}
  let input,output;
  if(args[0]==='--input'&&args.length===3){
    input=JSON.parse(await fs.readFile(args[1],'utf8'));output=args[2];
  } else if(args[0]==='--fetch-one-career'&&args.length===5&&args[4]==='--approved-api-export'){
    output=args[3];
    input=await capture(args[1],args[2]);
  } else {
    throw new Error('Usage: --self-test | --input snapshot.json output.json | --fetch-one-career CAREER SOURCE_REVISION output.json --approved-api-export');
  }
  const compiled=compileCatalogue(input);
  const json=JSON.stringify(compiled)+'\n';
  const digest=createHash('sha256').update(json).digest('hex');
  await fs.mkdir(path.dirname(output),{recursive:true});
  // Do not replace a known-good catalogue on failure or overwrite it by accident.
  const temporary=output+'.tmp-'+process.pid;
  try {
    await fs.writeFile(temporary,json,{flag:'wx'});
    await fs.link(temporary,output);
  } finally {await fs.rm(temporary,{force:true});}
  console.log(JSON.stringify({output,bytes:Buffer.byteLength(json),sha256:digest,counts:compiled.counts}));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
