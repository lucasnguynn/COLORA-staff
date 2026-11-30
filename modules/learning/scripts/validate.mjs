import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
const read=name=>JSON.parse(fs.readFileSync(new URL('../data/'+name,import.meta.url),'utf8'));
const base=read('questions.json');
const gem=['13','14','15','16'].flatMap(x=>read('gem-'+x+'.json'));
const care=read('care-17.json');
const applied=read('applied-cases.json');
const lessons=read('lessons.json');
const config=read('curriculum.json');
const reviewManifest=read('essentials-review.json');
const facts=read('brand-facts.json');
const questions=[...base,...gem,...care,...applied];
const portfolio=read('colora-gemstones.json');
const nine=['ruby','sapphire','garnet','topaz','aquamarine','citrine','peridot','spinel','tourmaline'];
assert.equal(portfolio.criteria.length,6);
assert.equal(portfolio.gems.length,9);
assert.deepEqual(portfolio.gems.map(g=>g.id),nine);
assert.equal(portfolio.questions.length,24);
assert.equal(new Set(portfolio.questions.map(q=>q.id)).size,24);
for(const g of portfolio.gems){
 assert(g.family&&g.mohs&&g.benefit&&g.caution&&g.reply&&g.source.startsWith('https://www.gia.edu/'));
}
for(const q of portfolio.questions){
 assert(q.q.length>8&&q.options.length===4&&new Set(q.options).size===4);
 assert(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<4&&q.why.length>14);
}
assert(portfolio.valueGuide?.criteria?.length===9,'Missing 100 point rubric');
assert.equal(portfolio.valueGuide.criteria.reduce((sum,c)=>sum+c.weight,0),100,'Rubric must total 100');
assert.equal(portfolio.valueGuide.criteria.slice(0,4).reduce((sum,c)=>sum+c.weight,0),40,'Color must have 40 points');
assert.equal(Object.keys(portfolio.valueGuide.gems).length,9,'Color guide needs nine gemstone profiles');
assert.equal(new Set(portfolio.valueGuide.criteria.map(c=>c.id)).size,9,'Duplicate rubric criterion');
for(const gem of portfolio.gems){
 const entry=portfolio.valueGuide.gems[gem.id];
 assert(entry?.high&&entry?.mid&&entry?.lower&&entry?.nuance&&entry?.sourcing,'Missing value tiers for '+gem.id);
 assert(entry.source.startsWith('https://www.gia.edu/'),'Missing official source '+gem.id);
}
assert(!/[\u2013\u2014]/.test(JSON.stringify(portfolio)),'Only plain hyphens permitted in gemstone curriculum');
console.log('PASS gemstone supplement: 9 profiles, 24 self-review questions and 100-point color value rubric; V10.3 exam unchanged');

const treatment=read('gem-treatments.json');
assert.equal(treatment.schema,1);
assert.equal(treatment.methods.length,12,'Treatment handbook needs 12 common methods');
assert.equal(treatment.stoneProfiles.length,9,'Treatment handbook needs 9 COLORA stone profiles');
assert.deepEqual(new Set(treatment.stoneProfiles.map(g=>g.id)),new Set(nine));
assert.equal(treatment.quiz.length,12,'Treatment practice needs 12 questions');
assert.equal(treatment.scenarios.length,6,'Customer treatment FAQ must contain six real-world cases');
assert.equal(new Set(treatment.methods.map(m=>m.id)).size,12);
assert.equal(new Set(treatment.quiz.map(q=>q.id)).size,12);
for(const m of treatment.methods){
 assert(m.title&&m.what&&m.price&&m.effect&&m.memory&&m.source.startsWith('https://www.gia.edu/'),'Incomplete method '+m.id);
 assert(['not-allowed','allowed-conditional'].includes(m.status),'Unknown COLORA policy for '+m.id);
}
assert.deepEqual(treatment.methods.filter(m=>m.status==='allowed-conditional').map(m=>m.id),['heat','irradiation'],'Heat and topaz-only irradiation can be accepted conditionally');
assert.match(treatment.methods.find(m=>m.id==='irradiation').memory,/topaz tự nhiên/);
assert.match(treatment.stoneProfiles.find(g=>g.id==='topaz').colora,/chiếu xạ kết hợp nhiệt/);
assert.match(treatment.policy.allowed,/topaz tự nhiên/);
assert.match(treatment.policy.notAllowed,/Ngoại lệ topaz không áp dụng cho các đá khác/);
assert.equal(treatment.quiz.find(q=>q.id==='TR-05').correct,1);
for(const q of treatment.quiz)assert(q.q.length>25&&q.options.length===4&&new Set(q.options).size===4&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<4&&q.why.length>15);
assert(treatment.policy.allowed.includes('sapphire')&&treatment.policy.allowed.includes('ruby'));
assert(!/(\u2013|\u2014)/.test(JSON.stringify(treatment)),'Avoid long dash punctuation in COLORA treatment material');
assert(!treatment.priceRules.some(x=>/\d+%/.test(x)),'No fabricated uniform treatment-price premiums');
execFileSync('node',['--check',new URL('../treatments.js',import.meta.url).pathname],{stdio:'pipe'});
console.log('PASS treatment guide: 12 methods, 9 gem profiles, six counseling cases, 12 self-review questions. V10.3 exam remains unchanged.');

assert.equal(base.length,206);
assert.equal(gem.length,53);
assert.equal(care.length,32);
assert.equal(applied.length,12);
assert.equal(questions.length,303);
assert.equal(lessons.length,17);
assert.equal(new Set(lessons.map(l=>l.id)).size,17);
const chapters=new Set(lessons.map(l=>l.id));
const pillars=['THƯƠNG HIỆU','SẢN PHẨM','KHÁCH HÀNG','HÀNH TRÌNH'];
const counts={CORE:0,BASIC:0,CARE:0,MKT:0,APPLIED:0};
const seen=new Set();let multi=0;
for(const q of questions){
 assert(!seen.has(q.id),'Duplicate id '+q.id);seen.add(q.id);
 assert(Object.hasOwn(counts,q.role),'Unknown role '+q.id);counts[q.role]++;
 assert(pillars.includes(q.pillar),'Wrong pillar '+q.id);
 assert(q.role==='APPLIED'?q.chapter==='A':chapters.has(q.chapter),'Wrong chapter '+q.id);
 assert(q.a.length===4&&new Set(q.a).size===4,'Choices '+q.id);
 assert(q.key.length>=1&&q.key.length<=3&&new Set(q.key).size===q.key.length,'Keys '+q.id);
 assert(q.key.every(i=>Number.isInteger(i)&&i>=0&&i<=3),'Key range '+q.id);
 assert(q.q.length>25&&q.why.length>20&&q.apply.length>20,'Content missing '+q.id);
 assert(!JSON.stringify(q).includes('https://'),'No embedded URL '+q.id);
 if(q.key.length>1)multi++;
}
assert.deepEqual(counts,{CORE:216,BASIC:18,CARE:32,MKT:25,APPLIED:12});
assert.equal(multi,12);
assert.equal(config.essential_ids.length,86);
assert.equal(new Set(config.essential_ids).size,86);
const core=questions.filter(q=>q.role==='CORE'),essential=core.filter(q=>config.essential_ids.includes(q.id));
assert.equal(essential.length,86);
assert.equal(reviewManifest.items.length,86);
assert.equal(new Set(reviewManifest.items.map(x=>x.id)).size,86);
assert(reviewManifest.items.every(x=>x.review_status==='PENDING_HUMAN_REVIEW'),'No question is officially signed off without reviewer');
for(const x of reviewManifest.items)assert(config.essential_ids.includes(x.id),'Review item not Essential '+x.id);
const exclusions=config.assessment_excluded_ids||[];
assert.deepEqual(exclusions.slice().sort(),['FN-033','FN-034','FN-035','GM-048','GM-053'].sort());
assert(exclusions.every(id=>reviewManifest.items.some(x=>x.id===id&&!x.assessment_eligible)),'Unapproved claims cannot enter exams');
const eligible=essential.filter(q=>!exclusions.includes(q.id));
assert.equal(eligible.length,81);
for(const chapter of chapters)assert(eligible.some(q=>q.chapter===chapter),'Exam lost chapter due to approval gate '+chapter);
for(const ch of chapters)assert(essential.some(q=>q.chapter===ch),'Essential coverage '+ch);
assert.deepEqual(config.critical_ids,['FN-062','FN-067','PC-022']);
for(const id of config.critical_ids)assert(config.essential_ids.includes(id),'Critical absent from Essentials');
assert.equal(applied.filter(q=>q.role==='APPLIED').length,12);
for(const p of pillars)assert.equal(applied.filter(q=>q.pillar===p).length,3);
assert.equal(config.exam.total,48);
assert.equal(Object.values(config.exam.pillar_quota).reduce((a,b)=>a+b,0),32);
assert.equal(config.exam.minimum_total,80);
assert.equal(config.exam.minimum_pillar,70);
assert.equal(facts.positioning.price_range_expected_vnd.min,null);
assert.equal(facts.positioning.price_range_expected_vnd.max,null);
assert.equal(facts.metal_system.brand_name,'COLORA SILVER');
assert.equal(facts.metal_system.silver_fineness_permille,null);
assert.equal(facts.metal_system.launch_all_products_use_genia276_ag930,false);
const photos=new Set();
for(const l of lessons){
 assert(l.title&&l.points.length>=8&&l.visual?.cards?.length>=3,'Lesson incomplete '+l.id);
 assert(Array.isArray(l.essential_point_indices)&&l.essential_point_indices.length>=4&&l.essential_point_indices.length<l.points.length,'Essential/Advanced content needs distinct scope '+l.id);
 assert(new Set(l.essential_point_indices).size===l.essential_point_indices.length,'Duplicate essential point '+l.id);
 assert(l.essential_point_indices.every(i=>Number.isInteger(i)&&i>=0&&i<l.points.length),'Out-of-range lesson index '+l.id);
 assert(l.learning_objective?.length>25,'Missing learning objective '+l.id);
 assert(l.teachback?.prompt?.length>25&&l.teachback?.sample?.length>25,'Teachback incomplete '+l.id);
 for(const p of l.visual.photos||[]){
  assert(p.src.startsWith('assets/')&&!p.src.includes('..'),'Unsafe image path');
  assert(fs.existsSync(new URL('../'+p.src,import.meta.url)),'Missing image '+p.src);
  photos.add(p.src);
 }
}
assert(photos.size>=4);
assert.equal(new Set(lessons.map(l=>l.learning_objective)).size,17,'All 17 chapters need distinct observable objectives');
assert.equal(lessons.reduce((n,l)=>n+l.essential_point_indices.length,0),117,'V10.3 Essentials lesson scope');
assert(lessons.find(l=>l.id==='09').essential_point_indices.includes(4),'Self-reward in Essentials');
assert(lessons.find(l=>l.id==='11').essential_point_indices.includes(1),'Desire in Essentials');
assert(lessons.find(l=>l.id==='11').essential_point_indices.includes(7),'Relationship in Essentials');
assert.equal(lessons.reduce((n,l)=>n+(l.practice_lab?.length||0),0),4,'Four CUG simulations required');
for(const l of lessons)for(const x of (l.practice_lab||[]))assert(x.scenario?.length>80&&x.task?.length>50&&x.guide?.length>90,'Weak learning simulation '+l.id);
assert(!lessons.find(l=>l.id==='12').points.some(p=>p.includes('100% post-consumer recycled')),'Unverified post-consumer claim');
assert(lessons.find(l=>l.id==='01').title.includes('DEMI-FINE'));
const materialPoints=lessons.find(l=>l.id==='07').points;
assert(materialPoints.some(p=>p.includes('GENIA276')&&p.includes('925‰')&&p.includes('sterling 925')&&p.includes('SKU')),'Chapter 07 must teach the supplier alloy and SKU-specific material standard');
assert(!materialPoints.some(p=>/100%.*(?:launch|GENIA276)/i.test(p)),'Chapter 07 must not teach an unverified universal alloy claim');
assert(lessons.find(l=>l.id==='04').points[0].includes('CHỜ DUYỆT'));
assert(lessons.find(l=>l.id==='17').points.some(p=>p.includes('COLORA SILVER')));
assert(!JSON.stringify(questions).includes('2,3–5 triệu'));
const originalFN=questions.filter(q=>q.id.startsWith('FN-'));
const longest=originalFN.filter(q=>q.key.length===1&&q.a[q.key[0]].length===Math.max(...q.a.map(x=>x.length))).length;
assert(longest/originalFN.length<=0.42,'Answer-length cues');
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
execFileSync('node',['--check',new URL('../app.js',import.meta.url).pathname],{stdio:'inherit'});
assert(app.includes('track-panel')&&app.includes('save-teachback'),'Learning UI missing');
assert(app.includes('essential_point_indices')&&app.includes('learningPoints.map'),'V10 Essentials must not display all advanced points');
assert(app.includes('role_advanced_chapters')&&app.includes('GỢI Ý CHO VỊ TRÍ'),'Role-focused advanced path not active');
assert(app.includes('optionOrders')&&app.includes('order.map((i,shown)'),'Exam option randomization missing');
assert(app.includes('LEGACY_KEY')&&app.includes('legacyAttempts'),'V9 migration missing');
assert(app.includes('countRecheck')&&app.includes('reviewedAfterWeek'),'7-day review not implemented');
assert(app.includes('countNeedReview')&&app.includes('firstCorrect'),'Progress states missing');
assert(app.includes("ASSESSMENT_VERSION='10.3'")&&app.includes('ASSESSMENT_BANK_ID'),'Version-aware assessments missing');
assert(app.includes('latestCurrentAttempt')&&app.includes('latestHistoricalAttempt'),'Historical/current results mixed');
assert(app.includes('practiceKey(q.id)')&&app.includes("CORE_PROGRESS_PREFIX='CORE:'"),'CORE progress not shared');
assert(app.includes('TÌNH HUỐNG CUG MÔ PHỎNG'),'Simulated customer learning cases not visible');
assert(app.includes('criticalMiss')&&app.includes('weakPillars'),'Mastery gates missing');
assert(app.includes('applied-cases.json'),'Applied cases not loaded');
const appliedLong=applied.filter(q=>q.a[q.key[0]].length===Math.max(...q.a.map(x=>x.length)));
const appliedShort=applied.filter(q=>q.a[q.key[0]].length===Math.min(...q.a.map(x=>x.length)));
assert(appliedLong.length<=3,'Applied cases leak the correct answer through length');
assert(appliedShort.length<=4,'Applied cases leak shortest-answer rule');
const notAbsolute=/mọi|luôn|chắc chắn|tuyệt đối|vĩnh viễn|không bao giờ|không thể/i;
const eWrong=essential.flatMap(q=>q.a.filter((_,i)=>!q.key.includes(i)));
assert(eWrong.filter(s=>notAbsolute.test(s)).length/eWrong.length<.25,'Essentials contain too many implausible absolute distractors');
// Behavioral test: generate 40 complete exams for each role and validate quotas, chapter spread and critical inclusion.
const suffix=`\nglobalThis.__audit={state,examBase,essentials,choiceHtml,modules,examRole,submitExam,practiceUpdate,reviewDue,markAssessmentVersion,saveObj,answered,practiceKey,latestCurrentAttempt,latestHistoricalAttempt,isCurrentAttempt};`;
const ctx={console,Math,Date,setInterval:()=>{},clearInterval:()=>{},scrollTo:()=>{},localStorage:{getItem:()=>null,setItem:()=>{}},document:{},window:{}};
vm.createContext(ctx);
vm.runInContext(app.replace(/boot\(\);\s*$/,'')+suffix,ctx,{timeout:5000});
vm.runInContext('render=function(){}',ctx);
const audit=ctx.__audit;
audit.state.bank=questions; audit.state.lessons=lessons;audit.state.curriculum=config;
for(const role of ['BASIC','CARE','MKT']){
 audit.state.role=role;
 for(let k=0;k<40;k++){
  const selection=audit.examBase();
  assert.equal(selection.length,48,'48 questions required '+role);
  assert.equal(new Set(selection.map(q=>q.id)).size,48,'Duplicate in exam');
  for(const chapter of chapters)assert(selection.some(q=>q.chapter===chapter),'Exam missed chapter '+chapter);
  for(const id of config.critical_ids)assert(selection.some(q=>q.id===id),'Exam missed safety gate '+id);
  for(const id of exclusions)assert(!selection.some(q=>q.id===id),'Unapproved question in exam '+id);
  assert.equal(selection.filter(q=>q.role==='CORE').length,32);
  assert.equal(selection.filter(q=>q.role==='APPLIED').length,8);
  assert.equal(selection.filter(q=>q.role===role).length,8);
  for(const p of pillars)assert.equal(selection.filter(q=>q.role==='APPLIED'&&q.pillar===p).length,2);
 }
}
for(const q of applied){const order=[2,0,3,1];const html=audit.choiceHtml(q,[],false,false,order);
 const opts=[...html.matchAll(/data-opt="(\d+)"/g)].map(x=>Number(x[1]));
 assert.deepEqual(opts,order,'Shuffled answer mapping mismatch '+q.id);
 const correctDisplayIndex=order.indexOf(q.key[0]);
 assert(correctDisplayIndex>=0&&opts[correctDisplayIndex]===q.key[0],'Wrong answer mapping '+q.id);
}
for(const role of ['BASIC','CARE','MKT']){
 audit.state.role=role;
 const advanced=audit.modules().filter(m=>m.role==='ADVANCED');
 const recommended=new Set(config.role_advanced_chapters[role]);
 assert(advanced.some(m=>recommended.has(m.chapter)),'No role advanced recommendations '+role);
}
// Behavioral regression: V10.1 results are history only; CORE progress follows the learner across roles.
const epochMigration=1800000000000;
audit.saveObj.attempts=[{role:'BASIC',score:92,passed:true,date:new Date(epochMigration).toISOString()}];
audit.saveObj.practice={
 'BASIC:FN-001':{correct:false,at:epochMigration,firstCorrect:false,attempts:1},
 'CARE:FN-001':{correct:true,at:epochMigration+86400000,firstCorrect:true,attempts:1},
 'CARE:ON-041':{correct:true,at:epochMigration,firstCorrect:true,attempts:1},
 'CARE:ON-045':{correct:true,at:epochMigration,firstCorrect:true,attempts:1},
 'MKT:ON-074':{correct:true,at:epochMigration,firstCorrect:true,attempts:1},
 'BASIC:AC-001':{correct:true,at:epochMigration,firstCorrect:true,attempts:1}
};
audit.saveObj.contentVersion='10.1';
audit.markAssessmentVersion();
assert.equal(audit.saveObj.contentVersion,'10.3');
assert.equal(audit.saveObj.practice['CORE:FN-001'].correct,true,'Shared CORE result should come from latest prior response');
assert.equal(audit.saveObj.practice['CORE:FN-001'].firstCorrect,false,'Known prior incorrect first attempt must remain');
assert(!audit.saveObj.practice['BASIC:AC-001'],'Revised Applied Cases must not inherit old responses');
assert(!audit.saveObj.practice['CARE:ON-045']&&!audit.saveObj.practice['MKT:ON-074'],'Reworded role questions must not inherit stale scores');
assert(audit.saveObj.legacyPractice['CARE:ON-045']&&audit.saveObj.legacyPractice['MKT:ON-074'],'Preserve prior answers for historical review');
assert(audit.saveObj.practice['CARE:ON-041'],'Role-specific results must remain');
audit.state.role='BASIC';assert.equal(audit.answered('FN-001').correct,true);
audit.state.role='CARE';assert.equal(audit.answered('FN-001').correct,true);
assert.equal(audit.answered('ON-041').correct,true);
assert.equal(audit.latestCurrentAttempt('BASIC'),undefined,'Old attempts cannot pass V10.3');
assert.equal(audit.latestHistoricalAttempt('BASIC').score,92,'Historical attempts preserved');
// V10.2 to V10.3: do not discard unchanged practice, but archive changed IDs and stale exam.
audit.saveObj.contentVersion='10.2';
audit.saveObj.attempts.unshift({role:'BASIC',score:96,passed:true,assessmentVersion:'10.2',bankId:'colora-v10.2-20261031',date:new Date(epochMigration+1).toISOString()});
audit.saveObj.practice['CORE:FN-062']={correct:true,at:epochMigration};
audit.saveObj.practice['CARE:AC-004']={correct:true,at:epochMigration};
audit.saveObj.practice['CARE:AC-001']={correct:true,at:epochMigration};
audit.saveObj.exam={role:'CARE',contentVersion:'10.2',bankId:'colora-v10.2-20261031'};
audit.markAssessmentVersion();
assert.equal(audit.saveObj.contentVersion,'10.3');
assert(!audit.saveObj.practice['CORE:FN-062']&&!audit.saveObj.practice['CARE:AC-004']);
assert(audit.saveObj.legacyPractice['CORE:FN-062']&&audit.saveObj.legacyPractice['CARE:AC-004']);
assert(audit.saveObj.practice['CARE:AC-001']);
assert.equal(audit.saveObj.exam,null);
assert.equal(audit.latestCurrentAttempt('BASIC'),undefined);
assert.equal(audit.latestHistoricalAttempt('BASIC').score,96);
audit.saveObj.attempts.shift();
// Behavioral regression: the exam records the role frozen at creation, not the profile role after navigation.
audit.state.role='BASIC';
const sample=audit.examBase();
audit.state.exam={role:'BASIC',contentVersion:'10.3',bankId:'colora-v10.3-20261130',ids:sample.map(q=>q.id),answers:Object.fromEntries(sample.map(q=>[q.id,q.key])),started:Date.now(),deadline:Date.now()+55000,optionOrders:{}};
audit.state.role='MKT';
audit.submitExam(false);
assert.equal(audit.state.attempt.role,'BASIC','Exam must not be recorded for a switched profile');
assert.equal(audit.state.attempt.score,100,'Fully correct exam scoring');
assert.equal(audit.state.attempt.passed,true,'Fully correct exam passes');
assert.equal(audit.state.attempt.assessmentVersion,'10.3');
assert.equal(audit.state.attempt.bankId,'colora-v10.3-20261130');
assert.equal(audit.latestCurrentAttempt('BASIC').assessmentVersion,'10.3');
assert.equal(audit.latestHistoricalAttempt('BASIC').score,92);
assert.equal(audit.isCurrentAttempt({role:'BASIC',assessmentVersion:'10.3',bankId:'invalid'}),false);
assert.equal(audit.examRole({role:'CARE'}),'CARE');
assert.equal(audit.examRole({role:'INVALID'}),null);
// Behavioral regression: preserve the first attempt and schedule 7-day and 30-day retrieval.
const day=86400000,epoch=1800000000000;
let row=audit.practiceUpdate(null,false,epoch);
assert.equal(row.firstCorrect,false);
row=audit.practiceUpdate(row,true,epoch+day);
assert.equal(row.firstCorrect,false,'Retried answer is not correct on first attempt');
assert.equal(audit.reviewDue(row,epoch+6*day),false);
assert.equal(audit.reviewDue(row,epoch+8*day),true);
row=audit.practiceUpdate(row,true,epoch+8*day);
assert.equal(row.reviewStage,1,'7-day review stage');
assert.equal(audit.reviewDue(row,epoch+37*day),false);
assert.equal(audit.reviewDue(row,epoch+38*day),true);
row=audit.practiceUpdate(row,true,epoch+38*day);
assert.equal(row.reviewStage,2,'30-day review stage');
assert.equal(audit.reviewDue(row,epoch+150*day),false,'Completed schedule stays complete');
const migrated=audit.practiceUpdate({correct:true,at:epoch,firstCorrect:null,attempts:2},true,epoch+8*day);
assert.equal(migrated.firstCorrect,null,'Do not claim first attempt for legacy data');
console.log('V10.3 QA pass: 303 questions, 86 Essentials, 117 core learning points, 4 CUG labs, 17 objectives, 120 exams, shared CORE migration and versioned results.');
