/* Unit tests for the independently rendered V2.1 pages. No network. */
"use strict";
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const assert=require("node:assert/strict");
const read=(file)=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const elements={};
function node(){return {innerHTML:"",value:"",dataset:{}};}
const doc={getElementById(id){return elements[id]||(elements[id]=node());},body:{appendChild(){}},createElement(){return {click(){},remove(){}}}};
const context={window:{},document:doc,location:{hash:"#/review"},URL,Blob,Date,setTimeout:()=>0};
for(const file of ["intelligence.js","data/approved-public.js","ops.js"])vm.runInNewContext(read(file),context,{timeout:5000});
const O=context.window.COLORA_OPS;
assert.ok(O);
assert.match(O.render("catalog"),/Chưa có SKU đã được phê duyệt công khai/);
assert.match(O.render("release"),/Chưa có phiên bản chính sách đã duyệt/);
assert.match(O.render("review"),/Khách phát hiện đá lỏng/);
assert.match(O.render("product","not-approved"),/Không có hồ sơ được phép hiển thị/);
const noApproval={sku:"R-01",name:"Demo",category:"ring",revision:"1",approvedOn:"2026-10-30",reviewerRole:"QC",gemstone:"Sapphire",metal:"Silver",finish:"Rh",care:"Clean",claims:[{text:"Sample only",verified:false,approvedOn:"2026-10-30"}],status:"draft"};
assert.equal(O.approved(noApproval),false);
assert.equal(O.approved(Object.assign({},noApproval,{status:"approved"})),false);
assert.equal(O.approved(Object.assign({},noApproval,{status:"approved",claims:[{text:"Sample only",verified:true,approvedOn:"2026-10-30"}]})),true);
function event(selector,dataset,value,checked){return {target:{value,checked,closest(s){return s===selector?{dataset,value,checked}:null;}}};}
assert.equal(O.click(event("[data-ops-start]",{opsStart:"stone-loose"})),true);
assert.match(elements["main-content"].innerHTML,/SCORING RUBRIC/);
for(const r of context.window.COLORA_INTELLIGENCE.rubric){
  const e=event("[data-ops-score]",{opsScore:r.id},"4");
  O.change(e);
}
O.click(event("[data-ops-evaluate]",{}));
let html=elements["main-content"].innerHTML;
assert.match(html,/100\/100/);
assert.match(html,/Đạt ngưỡng tham khảo/);
O.change(event("[data-ops-risk]",{opsRisk:"privacy"},null,true));
O.click(event("[data-ops-evaluate]",{}));
assert.match(elements["main-content"].innerHTML,/Cần coaching/);
O.click(event("[data-ops-back]",{}));
assert.match(elements["main-content"].innerHTML,/Khách phát hiện đá lỏng/);
console.log("PASS V2.1 catalog, empty policy registry, human review threshold and critical guardrails");


assert.match(O.render("catalog"),/Tra cứu dữ liệu sản phẩm từ Google Sheets/);
assert.match(O.render("catalog"),/Không tự động đồng bộ/);
assert.match(O.render("catalog"),/Xóa dữ liệu phiên này/);
assert.deepEqual(JSON.parse(JSON.stringify(O.parseProductCsv('\uFEFFMã,Tên,Giá áp dụng,SKU con (mã mới)\r\nDEMO,"Tên, thử",1000,DEMO-1\r\n\r\nDEMO2,"Dòng 1\nDòng ""2""",2000,DEMO-2'))),[
  ["Mã","Tên","Giá áp dụng","SKU con (mã mới)"],["DEMO","Tên, thử","1000","DEMO-1"],[""],["DEMO2",'Dòng 1\nDòng "2"',"2000","DEMO-2"]
]);
assert.equal(O.sourceHeader(O.parseProductCsv('Mã,Tên,Giá áp dụng,SKU con (mã mới)\nDEMO,Demo,100,DEMO-1'),"retail"),0);
assert.equal(O.sourceHeader(O.parseProductCsv('Tài liệu\nMã thiết kế,CHỐT,CẢM HỨNG THIẾT KẾ'),"story"),1);
assert.equal(O.sourceHeader(O.parseProductCsv('Mã,Tên,Giá áp dụng (lẻ)'),"combo"),0);
assert.equal(O.sourceHeader(O.parseProductCsv('GIÁ LẺ\nMã,Tên,VOUCHER 8%'),"discount"),1);
assert.equal(O.sourceHeader(O.parseProductCsv('Mã,Tên,Giá áp dụng (lẻ)'),"retail"),-1);
// Current COLORA SẢN PHẨM retail tab (12/2026) labels the child SKU column "SKU".
const currentRetail=O.parseProductCsv('Mã,SKU,Hình ảnh,Tên,Giá áp dụng\nR02,R02-SAP-MIX,,Thầm,"2,490,000 ₫"');
assert.equal(O.sourceHeader(currentRetail,"retail"),0);
assert.equal(currentRetail[0][1],"SKU con (mã mới)");
assert.equal(O.comparePriceRows(currentRetail,0,'retail')[0].delta,0);
assert.deepEqual(JSON.parse(JSON.stringify(O.parseProductCsv('A\tB\n1\t2'))),[["A","B"],["1","2"]]);
assert.throws(()=>O.parseProductCsv('A,B\n"not closed'),/ngoặc kép/);
assert.throws(()=>O.parseProductCsv(' \n'),/không có dữ liệu/);
console.log("PASS product source viewer: CSV/TSV, multiline fields, source headers and invalid files");

assert.match(O.render("catalog"),/15 thiết kế, 27 biến thể và combo/);
assert.match(O.render("catalog"),/N03-AQU-SKY/);
assert.match(O.render("catalog"),/Giá website lúc đối chiếu/);
assert.match(O.render("release"),/8% · 3 ngày/);
assert.match(O.render("release"),/chinh-sach-giao-hang/);
assert.match(O.render("release"),/24 tháng/);
assert.doesNotMatch(O.render("release"),/Coming Soon/);
console.log("PASS: public commercial snapshot distinct from QC-approved registry");

const fixture=[["T01","Synthetic","test","T01-ONE","2.000 ₫"],["T02","Synthetic","test","T02-TWO","3.000 ₫"],["T03","Synthetic","test","T03-THREE","4.000 ₫"],["T04","Synthetic","test","T04-FOUR","5.000 ₫"],["C99","Synthetic","test","C99-01","8.000 ₫"]];
const priceRows=O.parseProductCsv('Mã,Tên,Giá áp dụng,SKU con (mã mới)\nT01,Demo,1900,T01-ONE\nT02,Demo,"3.000 ₫",T02-TWO\nT05,Demo,1234,T05-MISSING\nT03,Demo,3900,T03-THREE\nT03,Demo,4000,T03-THREE\nT04,Demo,invalid,T04-FOUR');
const reconciled=O.comparePriceRows(priceRows,0,'retail',fixture);
const bySku=Object.fromEntries(reconciled.map(x=>[x.sku,x]));
assert.equal(bySku['T01-ONE'].delta,100);
assert.equal(bySku['T02-TWO'].delta,0);
assert.equal(bySku['T05-MISSING'].delta,null);
assert.equal(bySku['T05-MISSING'].website,null);
assert.equal(bySku['T03-THREE'].status,'Mã trùng trong CSV');
assert.equal(bySku['T04-FOUR'].source,null);
const comboRows=O.parseProductCsv('Mã,Tên,Giá áp dụng (lẻ)\nSKU combo con,GIÁ COMBO THƯƠNG MẠI\nC99-01,8100');
assert.equal(O.comparePriceRows(comboRows,1,'combo',fixture)[0].delta,-100);
assert.equal(O.publicCatalog().length,28);
assert.equal(O.publicCatalog().filter(a=>a[3]!=="Chưa hiển thị").length,17);
assert.match(O.render('catalog'),/Ba lớp tách biệt/);
assert.match(O.render('catalog'),/Đối chiếu giá theo đúng SKU/);
console.log('PASS exact unique-SKU reconciliation, unmatched and duplicate IDs, invalid price, retail/combos');

assert.equal(O.parseVnd('0'),null);
assert.equal(O.parseVnd('0 ₫'),null);
assert.equal(O.parseVnd('-5000'),null);
assert.equal(O.parseVnd('1.000,00'),null);
assert.equal(O.parseVnd('5.000 ₫'),5000);
const duplicate=O.comparePriceRows(priceRows,0,'retail',fixture.concat([fixture[0]]));
assert.equal(duplicate.find(x=>x.sku==='T01-ONE').status,'Mã trùng trên website snapshot');
assert.equal(duplicate.find(x=>x.sku==='T01-ONE').delta,null);
const flagged=O.comparePriceRows(O.parseProductCsv('Mã,Tên,Giá áp dụng,SKU con (mã mới)\nN04,Demo,1000,N04-SAP-SONGAE'),0,'retail');
assert.match(flagged[0].status,/Cần xác minh hồ sơ/);
assert.match(flagged[0].issue,/ĐẶT TRƯỚC/);
assert.match(O.render('catalog'),/Chưa đủ căn cứ báo giá\/kỹ thuật/);
console.log('PASS price audit guardrails: zero prices, duplicate public IDs, unresolved SKU meaning');

const auditRetail=O.parseProductCsv('SKU con (mã mới),Giá áp dụng\nT01-ONE,2000\nT02-TWO,3000\nT03-THREE,4000\nT03-THREE,5000');
const auditCombos=O.parseProductCsv('SKU combo con,SKU con 1,SKU con 2,SKU con 3,Tổng giá lẻ SKU con,GIÁ COMBO THƯƠNG MẠI\nC99-01,T01-ONE,T02-TWO,,5000,4800\nC99-02,T01-ONE,T02-TWO,,4000,5100\nC99-03,T01-ONE,T03-THREE,,6000,5000\nC99-04,T01-ONE,T05-MISSING,,5000,4800');
const auditResults=O.auditComboRows(auditRetail,auditCombos);
assert.equal(auditResults[0].sum,5000);
assert.equal(auditResults[0].savings,200);
assert.equal(auditResults[0].flags.length,0);
assert(auditResults[1].flags.includes('Tổng giá lẻ lệch'));
assert(auditResults[1].flags.includes('Combo không tiết kiệm so với lẻ'));
assert.equal(auditResults[2].sum,null);
assert.equal(auditResults[3].sum,null);
assert.equal(O.auditComboRows(auditRetail,[['missing']]),null);
assert.match(O.render('catalog'),/Kiểm tra tổng giá lẻ của combo/);
console.log('PASS local combo arithmetic, duplicate and missing component codes');

const adminFixture=O.parseProductCsv('SKU,Giá vốn,Giá bán,Giá so sánh\nT01-ONE,100,2000,3000\nT02-TWO,100,2900,3000\nT03-THREE,100,4000,5000\nC99-01,100,4700,5000\nC99-02,100,5100,6000\nC99-02,100,5200,6000\nEXTRA,100,900,1000\n,100,1000,1000');
const projected=O.projectHaravan(adminFixture);
assert.equal(projected[0].length,2);
assert.equal(projected[1][1],'2000');
assert.throws(()=>O.projectHaravan([['SKU','Giá vốn','Giá so sánh'],['T01-ONE','100','900']]),/Cần CSV Haravan/);
assert.equal(O.projectHaravan([['Mã phiên bản sản phẩm','Giá'],['T01-ONE','2000']])[1][1],'2000');
const hv=O.reconcileHaravan(auditRetail,auditCombos,projected);
const hvBy=Object.fromEntries(hv.rows.map(x=>[x.sku,x]));
assert.equal(hv.unkeyed,1);
assert.equal(hvBy['T01-ONE'].status,'Khớp số học');
assert.equal(hvBy['T02-TWO'].delta,-100);
assert.equal(hvBy['T03-THREE'].status,'Mã trùng nguồn nội bộ');
assert.equal(hvBy['C99-01'].delta,-100);
assert.equal(hvBy['C99-02'].status,'Mã trùng Haravan');
assert.equal(hvBy['C99-03'].status,'Chưa có trong file Haravan');
assert.equal(hvBy.EXTRA.status,'Ngoài danh mục nguồn');
assert.match(O.render('catalog'),/Đối chiếu Haravan Admin với nguồn giá/);
console.log('PASS Haravan local export projection and master reconciliation');

const retail=O.retailCatalog();
assert.equal(retail.length,31);
assert.equal(new Set(retail.map(a=>a[0])).size,15);
assert.equal(new Set(retail.map(a=>a[3])).size,30);
assert.equal(retail.filter(a=>a[3]==='R06-AGP-SAP-OV-6').length,2);
assert.ok(retail.some(a=>a[3]==='R03-AGP-TOP-MQ-12'&&a[4]===3190000&&a[6]==='12'));
assert.ok(retail.every(a=>a[3].includes('-AGG-')?a[5].includes('18K Gold-plated + Nano'):a[5].includes('Mạ Palladium + Rhodium, phủ Nano')));
assert.ok(retail.every(a=>!a[5].includes('Xử lý đá:')));
assert.match(O.render('catalog'),/15 thiết kế, 31 biến thể lẻ/);
assert.match(O.render('catalog'),/SKU trùng/);
assert.match(O.render('catalog'),/Tham chiếu lịch sử/);
console.log('PASS latest retail reference, duplicate SKU warning, finish, legacy snapshot and privacy');

const inventoryCsv=O.parseProductCsv('Mã,SKU,Tên,Tồn kho,Giá áp dụng\nR01,R01-AGP-RUB-OV-6,Dương,0,6690000\nR06,R06-AGP-SAP-OV-6,Ánh,2,4290000\nR06,R06-AGP-SAP-OV-6,Ánh,3,4290000');
assert.equal(O.sourceHeader(inventoryCsv,'retail'),0);
assert.equal(O.inventoryForSku(inventoryCsv,0,'R01-AGP-RUB-OV-6'),0);
assert.equal(O.inventoryForSku(inventoryCsv,0,'R06-AGP-SAP-OV-6'),null);
assert.match(O.render('catalog'),/Tồn kho: nạp CSV SP Lẻ để xem/);
console.log('PASS local-only inventory, zero inventory preserved, ambiguous SKU blocked');
