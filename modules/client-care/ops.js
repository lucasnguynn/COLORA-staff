/* COLORA Academy V2.1 | Public release gate + local facilitator scoring.
   This script never sends network requests or stores submitted review information.
*/
(function(){
  "use strict";
  var I=window.COLORA_INTELLIGENCE||{situations:[],rubric:[]};
  var P=window.COLORA_PUBLIC_RELEASES||{products:[],policies:[]};
  var state={scenarioId:null,ratings:{},redFlags:{},scored:false,notes:""};
  var forbidden=/(\b(cccd|cmnd|passport|s[oố] ?đi[eệ]n ?tho[aạ]i|email|địa chỉ khách|mã đơn thật)\b)/i;

  function h(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function safeUrl(s){try{var u=new URL(s);return u.protocol==="https:"?u.href:"";}catch(e){return "";}}
  function validDate(s){return typeof s==="string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));}
  function approved(p){
    return !!(p&&p.status==="approved"&&p.sku&&p.name&&p.revision&&validDate(p.approvedOn)&&p.reviewerRole&&p.metal&&p.gemstone&&p.finish&&p.care&&Array.isArray(p.claims)&&p.claims.every(function(c){return c&&c.verified===true&&validDate(c.approvedOn)&&c.text;}));
  }
  function approvedPolicy(p){return !!(p&&p.status==="approved"&&p.id&&p.title&&p.version&&p.reviewerRole&&validDate(p.effectiveOn)&&validDate(p.approvedOn)&&safeUrl(p.url));}
  function products(){return Array.isArray(P.products)?P.products.filter(approved):[];}
  function policies(){return Array.isArray(P.policies)?P.policies.filter(approvedPolicy):[];}
  function title(k,t,p){return '<div class="page-intro"><p class="eyebrow">'+h(k)+'</p><h1 class="heading-serif">'+h(t)+'</h1><p class="page-subtitle">'+h(p)+'</p></div>';}
  function notice(t){return '<div class="notice">'+t+'</div>';}
  function page(s){return '<div class="page">'+s+'</div>';}
  function score(){
    var weighted=I.rubric.reduce(function(n,r){var v=state.ratings[r.id]||0;return n+r.weight*v/4;},0);
    var missed=I.rubric.filter(function(r){return r.critical&&(state.ratings[r.id]||0)<3;});
    var flagged=Object.keys(state.redFlags).filter(function(k){return state.redFlags[k];});
    return {points:Math.round(weighted),missed:missed,flagged:flagged,meetsReference:weighted>=80&&missed.length===0&&flagged.length===0};
  }

  // Read-only session viewer: no real product data is bundled, sent or persisted.
  var sourceTabs=[["retail","Giá sản phẩm (lẻ)"],["story","Tên sản phẩm + ý nghĩa"],["combo","Giá sản phẩm (combo)"],["discount","Giá sản phẩm (định mức giảm giá)"],["haravan","Haravan Admin - SKU và giá bán"]];
  var sourceState={active:"retail",files:Object.create(null),query:"",error:"",generation:0};
  function parseProductCsv(text){
    text=String(text||"").replace(/^\uFEFF/,"");
    if(text.length>2000000)throw Error("Tệp vượt giới hạn 2 MB.");
    var rows=[],row=[],field="",quoted=false,closed=false,delim=",";
    // Sheets CSV uses comma; support tab-separated exports too.
    var first=text.split(/\r?\n/,1)[0];
    if(first.indexOf("\t")>=0)delim="\t";
    function cell(){row.push(field);field="";closed=false;}
    function end(){cell();rows.push(row);row=[];if(rows.length>1500)throw Error("Tệp vượt 1.500 dòng.");}
    for(var i=0;i<text.length;i++){
      var ch=text[i];
      if(quoted){if(ch==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=ch;continue;}
      if(ch===delim){cell();continue;}
      if(ch==="\r"||ch==="\n"){if(ch==="\r"&&text[i+1]==="\n")i++;end();continue;}
      if(closed)throw Error("CSV không đúng định dạng sau dấu ngoặc kép.");
      if(ch==='"'&&field===""){quoted=true;continue;}
      field+=ch;
    }
    if(quoted)throw Error("CSV thiếu dấu ngoặc kép đóng.");
    if(field!==""||row.length||closed)end();
    if(!rows.some(function(r){return r.some(function(v){return v.trim()!=="";});}))throw Error("Tệp không có dữ liệu.");
    if(rows.some(function(r){return r.length>60;}))throw Error("Tệp có quá nhiều cột.");
    return rows;
  }
  function normalized(v){return String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase();}
  // Since 12/2026 the retail tab labels the child-SKU column "SKU" instead of "SKU con (mã mới)".
  // Rename that header cell in memory so every retail check keeps one exact key.
  function aliasRetailHeader(rows){
    rows.forEach(function(r){var k=r.map(function(v){return String(v).trim().toLowerCase();});
      if(k.indexOf("sku con (mã mới)")<0&&k.indexOf("giá áp dụng")>=0&&k.indexOf("mã")>=0&&k.indexOf("tên")>=0){var i=k.indexOf("sku");if(i>=0)r[i]="SKU con (mã mới)";}});
    return rows;
  }
  function sourceHeader(rows,type){
    if(type==="haravan")return 0;
    if(type==="retail")aliasRetailHeader(rows);
    var expected={retail:["mã","tên","sku con (mã mới)","giá áp dụng"],story:["mã thiết kế","chốt","cảm hứng thiết kế"],combo:["mã","tên","giá áp dụng (lẻ)"],discount:["mã","tên","voucher 8%"]}[type];
    return rows.findIndex(function(r){var fields=r.map(function(v){return v.trim().toLowerCase();});return expected.every(function(v){return fields.indexOf(v)>=0;});});
  }
  function sourceResults(){
    var item=sourceState.files[sourceState.active];
    if(!item)return '<p class="care-note">Chưa nạp bảng này. Tải CSV từ Google Sheets bằng tài khoản được COLORA cấp quyền, sau đó chọn tệp tại đây.</p>';
    var rows=item.rows,q=normalized(sourceState.query.trim()),headerIndex=item.header,header=rows[headerIndex];
    var nonempty=rows.map(function(r,i){return {r:r,i:i};}).filter(function(x){return x.i!==headerIndex&&x.r.some(function(v){return v.trim()!=="";});});
    var data=nonempty.filter(function(x){return !q||normalized(x.r.join(" ")).indexOf(q)>=0;});
    var width=Math.max.apply(null,rows.map(function(r){return r.length;}));
    var letters=function(i){var s="";for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
    // Mixed-layout combo/discount sheets contain multiple header rows.
    // Preserve those rows and use column letters to avoid misleading labels.
    var uniform=sourceState.active==="retail"||sourceState.active==="story"||sourceState.active==="haravan";
    return '<p class="source-line">'+h(item.name)+' · Nạp lúc '+h(item.loadedAt?new Date(item.loadedAt).toLocaleString('vi-VN'):'không xác định')+' · '+data.length+' / '+nonempty.length+' dòng dữ liệu không rỗng · Chưa xác minh QC</p>'+
      '<div style="overflow-x:auto;max-width:100%" tabindex="0" role="region" aria-label="Bảng sản phẩm có thể cuộn ngang"><table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr><th scope="col" style="padding:10px;text-align:left">Dòng</th>'+
      Array.from({length:width},function(_,i){return '<th scope="col" style="padding:10px;text-align:left;min-width:105px;border-bottom:1px solid #ccc">'+h(uniform&&header[i]?header[i]:letters(i))+'</th>';}).join("")+'</tr></thead><tbody>'+
      (uniform?"":'<tr><th scope="row" style="padding:10px">Tiêu đề</th>'+Array.from({length:width},function(_,i){return '<td style="padding:10px;font-weight:600">'+h(header[i]||"")+'</td>';}).join("")+'</tr>')+
      data.map(function(x){return '<tr><th scope="row" style="padding:10px;vertical-align:top;text-align:left">'+(x.i+1)+'</th>'+Array.from({length:width},function(_,i){return '<td style="padding:10px;vertical-align:top;white-space:pre-wrap;border-bottom:1px solid #ddd">'+h(x.r[i]||"")+'</td>';}).join("")+'</tr>';}).join("")+
      '</tbody></table></div>'+(data.length?"":'<p>Không tìm thấy dòng phù hợp.</p>');
  }

  // Only compare exact, unique SKU codes. Never join on design name or a parent price.
  function parseVnd(v){
    var s=String(v==null?"":v).trim().replace(/\s*(?:₫|đ|VND)$/i,"").trim();
    if(/^\d+$/.test(s))return Number.isSafeInteger(Number(s))&&Number(s)>0?Number(s):null;
    if(/^\d{1,3}(?:[.,]\d{3})+$/.test(s)&&!(s.includes(".")&&s.includes(","))){
      var n=Number(s.replace(/[.,]/g,""));return Number.isSafeInteger(n)&&n>0?n:null;
    }
    return null;
  }
  function comparePriceRows(rows,headerIndex,kind,snapshot){
    var header=rows[headerIndex]||[],keys=header.map(function(v){return String(v).trim().toLowerCase();});
    var skuKey=kind==="combo"?"sku combo con":"sku con (mã mới)",priceKey=kind==="combo"?"giá combo thương mại":"giá áp dụng";
    var si=keys.indexOf(skuKey),pi=keys.indexOf(priceKey);
    if(si<0||pi<0)return [];
    var groups=Object.create(null),site=Object.create(null);
    (snapshot||websiteCatalog).forEach(function(a){if(a[3]&&a[3]!=="Chưa hiển thị"){var id=a[3].toUpperCase();if(!site[id])site[id]=[];site[id].push(a);}});
    rows.slice(headerIndex+1).forEach(function(r){
      var id=String(r[si]||"").trim().toUpperCase();
      if(!/^[A-Z]\d{2}-[A-Z0-9-]+$/.test(id))return;
      if(!groups[id])groups[id]=[];
      groups[id].push(parseVnd(r[pi]));
    });
    return Object.keys(groups).map(function(id){
      var g=groups[id],matches=site[id]||[],pub=matches.length===1?matches[0]:null,p=pub?parseVnd(pub[4]):null,s=g.length===1?g[0]:null,delta=p!==null&&s!==null?p-s:null;
      var issue=pub&&websiteIssues[pub[0]];
      return {sku:id,source:s,website:p,delta:delta,issue:issue||"",status:matches.length>1?"Mã trùng trên website snapshot":g.length!==1?"Mã trùng trong CSV":s===null?"Giá CSV không hợp lệ":!pub?"Chưa có mã trùng trên snapshot":p===null?"Website chưa có giá số":issue?"Cần xác minh hồ sơ trước khi báo giá":delta===0?"Khớp giá tham chiếu":"Chênh giá - cần kiểm tra"};
    });
  }
  function priceAuditPanel(){
    var results=[];
    if(sourceState.files.retail){var r=sourceState.files.retail;results=results.concat(comparePriceRows(r.rows,r.header,"retail"));}
    if(sourceState.files.combo){var b=sourceState.files.combo,idx=b.rows.findIndex(function(row){var fields=row.map(function(v){return String(v).trim().toLowerCase();});return fields.includes("sku combo con")&&fields.includes("giá combo thương mại");});if(idx>=0)results=results.concat(comparePriceRows(b.rows,idx,"combo"));}
    var fmt=function(v){return v===null?"—":v.toLocaleString("vi-VN")+" ₫";};
    if(!results.length)return '<p class="care-note">Nạp CSV giá lẻ hoặc bảng combo có phần SKU combo con để đối chiếu tự động giá theo đúng mã SKU.</p>';
    return '<p class="source-line">'+results.length+' SKU trong CSV · '+results.filter(function(x){return x.delta!==null;}).length+' mã có giá số từ cả hai nguồn · '+results.filter(function(x){return x.delta!==null&&x.delta!==0;}).length+' chênh giá</p><p class="care-note">So với giá website lưu ngày 15/12/2026, không phải giá checkout trực tiếp. Không suy diễn mã thiếu, không so giá SKU cha, không tự báo giá hoặc thay đổi nguồn. Khớp giá không xác nhận đá, finish hoặc QC.</p><div style="overflow-x:auto" role="region" aria-label="Đối chiếu giá theo SKU" tabindex="0"><table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr><th scope="col">SKU</th><th scope="col">CSV</th><th scope="col">Website</th><th scope="col">Chênh website - CSV</th><th scope="col">Kết quả</th></tr></thead><tbody>'+results.map(function(x){return '<tr>'+[x.sku,fmt(x.source),fmt(x.website),x.delta===null?"—":(x.delta>0?"+":"")+fmt(x.delta),x.status+(x.issue?" · "+x.issue:"")].map(function(v){return '<td style="padding:8px;border-bottom:1px solid #ddd">'+h(v)+'</td>';}).join("")+'</tr>';}).join("")+'</tbody></table></div>';
  }


  // Check arithmetic of imported retail and commercial combo CSVs in memory.
  // Nothing in this result authorizes a price, a discount, or a product release.
  function sheetSection(rows,required){
    var idx=rows.findIndex(function(row){var h=row.map(function(v){return String(v).trim().toLowerCase();});return required.every(function(k){return h.includes(k);});});
    if(idx<0)return null;
    return {header:rows[idx].map(function(v){return String(v).trim().toLowerCase();}),data:rows.slice(idx+1)};
  }
  function readSkuGroups(section,idKey,priceKey){
    var groups=Object.create(null),idIndex=section.header.indexOf(idKey),priceIndex=section.header.indexOf(priceKey);
    section.data.forEach(function(row){var id=String(row[idIndex]||"").trim().toUpperCase();if(!/^[A-Z]\d{2}-[A-Z0-9-]+$/.test(id))return;
      if(!groups[id])groups[id]=[];groups[id].push({price:parseVnd(row[priceIndex]),row:row});});
    return groups;
  }
  function auditComboRows(retailRows,comboRows){
    var retail=sheetSection(retailRows,["sku con (mã mới)","giá áp dụng"]),combo=sheetSection(comboRows,["sku combo con","sku con 1","sku con 2","sku con 3","tổng giá lẻ sku con","giá combo thương mại"]);
    if(!retail||!combo)return null;
    var r=readSkuGroups(retail,"sku con (mã mới)","giá áp dụng"),c=readSkuGroups(combo,"sku combo con","giá combo thương mại");
    return Object.keys(c).map(function(id){
      var entries=c[id],entry=entries[0],row=entry.row,flags=[];
      if(entries.length!==1)flags.push("Mã combo trùng");
      var parts=["sku con 1","sku con 2","sku con 3"].map(function(k){return String(row[combo.header.indexOf(k)]||"").trim().toUpperCase();}).filter(Boolean);
      if(parts.length<2)flags.push("Thiếu SKU thành phần");
      var sum=0,valid=parts.length>=2;
      parts.forEach(function(k){var found=r[k];if(!found||found.length!==1||found[0].price===null){valid=false;flags.push("SKU thành phần chưa xác định: "+k);}else sum+=found[0].price;});
      if(!valid||!Number.isSafeInteger(sum))sum=null;
      var stated=parseVnd(row[combo.header.indexOf("tổng giá lẻ sku con")]);
      if(stated===null)flags.push("Tổng lẻ ghi trong combo không hợp lệ");
      if(sum!==null&&stated!==null&&sum!==stated)flags.push("Tổng giá lẻ lệch");
      if(entry.price===null)flags.push("Giá combo không hợp lệ");
      if(sum!==null&&entry.price!==null&&entry.price>=sum)flags.push("Combo không tiết kiệm so với lẻ");
      return {sku:id,sum:sum,stated:stated,price:entry.price,savings:sum!==null&&entry.price!==null?sum-entry.price:null,flags:flags};
    });
  }
  function comboIntegrityPanel(){
    if(!sourceState.files.retail||!sourceState.files.combo)return '<p class="care-note">Nạp cả CSV giá lẻ và combo để kiểm tra tổng cấu hình. Không dùng giá SKU cha.</p>';
    var data=auditComboRows(sourceState.files.retail.rows,sourceState.files.combo.rows);
    if(!data||!data.length)return '<p class="notice">Thiếu bảng chi tiết SKU combo con hoặc trường thành phần. Không thể xác nhận đối chiếu.</p>';
    var fmt=function(v){return v===null?"—":v.toLocaleString("vi-VN")+" ₫";};
    var bad=data.filter(function(a){return a.flags.length;}).length;
    return '<p class="source-line">'+data.length+' cấu hình · '+(data.length-bad)+' không phát hiện lệch số học · '+bad+' cần kiểm tra</p><p class="care-note">Chỉ so số học theo hai CSV đã nạp. Chưa xác nhận điều kiện voucher, mức giảm được duyệt, tồn kho, thành phần kỹ thuật hoặc giá checkout.</p><div style="overflow-x:auto" role="region" aria-label="Đối chiếu cấu hình combo" tabindex="0"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th scope="col">SKU combo</th><th scope="col">Tổng lẻ tính lại</th><th scope="col">Tổng lẻ ghi nhận</th><th scope="col">Giá combo</th><th scope="col">Tiết kiệm</th><th scope="col">Kết quả</th></tr></thead><tbody>'+data.map(function(a){return '<tr>'+[a.sku,fmt(a.sum),fmt(a.stated),fmt(a.price),fmt(a.savings),a.flags.length?a.flags.join("; "):"Khớp số học"].map(function(v){return '<td style="padding:8px;border-bottom:1px solid #ddd">'+h(v)+'</td>';}).join("")+'</tr>';}).join("")+'</tbody></table></div>';
  }


  // Haravan admin export: retain only SKU and selling price. No API or store mutation.
  function projectHaravan(rows){
    var idx=-1,sku=-1,price=-1;
    for(var i=0;i<rows.length;i++){
      var h=rows[i].map(function(v){return normalized(v).trim();});
      var a=h.indexOf("sku"),b=h.indexOf("gia ban");
      if(a<0||b<0){a=h.indexOf("ma phien ban san pham");b=h.indexOf("gia");}
      if(a>=0&&b>=0){idx=i;sku=a;price=b;break;}
    }
    if(idx<0)throw Error("Cần CSV Haravan có cột SKU + Giá bán hoặc Mã phiên bản sản phẩm + Giá; không dùng giá vốn hoặc giá so sánh.");
    var out=[["SKU","Giá bán"]];
    rows.slice(idx+1).forEach(function(r){if(r[sku]||r[price])out.push([String(r[sku]||"").trim(),String(r[price]||"").trim()]);});
    if(out.length===1)throw Error("CSV Haravan không có dòng giá.");
    return out;
  }
  function reconcileHaravan(retailRows,comboRows,adminRows){
    var retail=sheetSection(retailRows,["sku con (mã mới)","giá áp dụng"]),combo=sheetSection(comboRows,["sku combo con","giá combo thương mại"]);
    if(!retail||!combo)return null;
    var r=readSkuGroups(retail,"sku con (mã mới)","giá áp dụng"),c=readSkuGroups(combo,"sku combo con","giá combo thương mại"),a=Object.create(null);
    var unkeyed=0;
    projectHaravan(adminRows).slice(1).forEach(function(row){var id=row[0].trim().toUpperCase();if(!id){unkeyed++;return;}if(!a[id])a[id]=[];a[id].push(parseVnd(row[1]));});
    var ids=Array.from(new Set(Object.keys(r).concat(Object.keys(c),Object.keys(a))));
    return {unkeyed:unkeyed,rows:ids.map(function(id){
      var target=(r[id]||[]).concat(c[id]||[]),live=a[id]||[],sp=target.length===1?target[0].price:null,hp=live.length===1?live[0]:null;
      var status=target.length>1?"Mã trùng nguồn nội bộ":live.length>1?"Mã trùng Haravan":!target.length?"Ngoài danh mục nguồn":!live.length?"Chưa có trong file Haravan":sp===null||hp===null?"Giá không hợp lệ":sp===hp?"Khớp số học":"Chênh giá - chờ duyệt";
      var issue=websiteIssues[id.split("-")[0]]||"";
      return {sku:id,source:sp,admin:hp,delta:sp!==null&&hp!==null?hp-sp:null,status:status,issue:issue};
    })};
  }
  function haravanPanel(){
    if(!sourceState.files.retail||!sourceState.files.combo||!sourceState.files.haravan)return '<p class="care-note">Nạp đủ CSV giá lẻ, combo và Haravan (chỉ SKU + giá bán). Đối chiếu file xuất tại Admin, không phải giá checkout trực tiếp.</p>';
    var x=reconcileHaravan(sourceState.files.retail.rows,sourceState.files.combo.rows,sourceState.files.haravan.rows);
    if(!x)return '<p class="notice">Thiếu header chi tiết của bảng nội bộ.</p>';
    var fmt=function(v){return v===null?"—":v.toLocaleString("vi-VN")+" ₫";};
    return '<p class="source-line">'+x.rows.length+' mã hợp nhất · '+x.rows.filter(function(r){return r.status==="Khớp số học";}).length+' khớp số học · '+x.rows.filter(function(r){return r.status==="Chênh giá - chờ duyệt";}).length+' chênh giá · '+x.unkeyed+' dòng Haravan thiếu SKU</p><p class="care-note">Không tự ghi đè Haravan. Xác nhận đúng biến thể, nguồn giá được duyệt, ưu đãi và quyền hạn. Không coi khớp số học là QC. Giá vốn, tồn kho và các cột khác không được giữ trong bộ nhớ bảng.</p><div style="overflow-x:auto" role="region" aria-label="Đối chiếu giá Haravan" tabindex="0"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th scope="col">SKU</th><th scope="col">Nguồn nội bộ</th><th scope="col">Haravan</th><th scope="col">Chênh Haravan - nguồn</th><th scope="col">Kết quả</th></tr></thead><tbody>'+x.rows.map(function(r){return '<tr>'+[r.sku,fmt(r.source),fmt(r.admin),fmt(r.delta),r.status+(r.issue?" · "+r.issue:"")].map(function(v){return '<td style="padding:8px;border-bottom:1px solid #ddd">'+h(v)+'</td>';}).join("")+'</tr>';}).join("")+'</tbody></table></div>';
  }

  function sourcePanel(){
    return '<article class="ops-panel" style="margin:20px 0"><p class="eyebrow">PRODUCT SOURCE · STAFF REFERENCE</p><h2>Tra cứu dữ liệu sản phẩm từ Google Sheets</h2><p>Chọn một trong bốn tab của bảng COLORA SẢN PHẨM hoặc file giá xuất từ Haravan Admin. Với Haravan, ưu tiên file đã bỏ giá vốn, tồn kho và thông tin không cần thiết; chỉ giữ SKU và giá bán. Trong Google Sheets, chọn Tệp → Tải xuống → Giá trị được phân tách bằng dấu phẩy (.csv, trang tính hiện tại). Nạp bản mới nhất để đối chiếu tên, SKU, đá, finish, kỹ thuật, giá lẻ, combo và định mức.</p>'+
      notice('<strong>Chỉ dùng để đối chiếu nội bộ.</strong> Không phải bản công bố được Product/QC phê duyệt. Không nhập dữ liệu khách, BOM, giá vốn hoặc hồ sơ mật. Tệp được đọc trong trình duyệt, không gửi đi hoặc lưu vào bộ nhớ bền vững. Không tự động đồng bộ; tải CSV mới khi nguồn thay đổi. Ảnh nhúng và công thức không được CSV giữ lại.')+
      '<label for="product-source-tab">Bảng cần tra cứu</label><select id="product-source-tab" style="display:block;width:100%;margin:8px 0">'+sourceTabs.map(function(t){return '<option value="'+t[0]+'"'+(sourceState.active===t[0]?" selected":"")+'>'+h(t[1])+(sourceState.files[t[0]]?" · Đã nạp":"")+'</option>';}).join("")+'</select>'+
      '<label for="product-source-file">Nạp CSV hoặc TSV</label><input id="product-source-file" type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" style="display:block;max-width:100%;margin:8px 0">'+
      '<div class="progress-actions"><button type="button" class="btn btn-ghost" data-product-source-clear="1">Xóa dữ liệu phiên này</button></div>'+
      '<p id="product-source-error" role="alert">'+h(sourceState.error)+'</p><label for="product-source-search">Tìm tên, mã SKU, đá hoặc giá</label><input id="product-source-search" type="search" class="roleplay-textarea" style="min-height:0" value="'+h(sourceState.query)+'" placeholder="Tìm kiếm trong tab đã nạp">'+
      '<div id="product-source-results" aria-live="polite">'+sourceResults()+'</div><h3 style="margin-top:24px">Đối chiếu giá theo đúng SKU</h3>'+priceAuditPanel()+'<h3 style="margin-top:24px">Kiểm tra tổng giá lẻ của combo</h3>'+comboIntegrityPanel()+'<h3 style="margin-top:24px">Đối chiếu Haravan Admin với nguồn giá</h3>'+haravanPanel()+'</article>';
  }
  function renderSource(){var main=document.getElementById("main-content");if(main&&document.getElementById("product-source-results"))main.innerHTML=catalog();}
  function loadSourceFile(file,type){
    var generation=++sourceState.generation;
    if(!file)return;
    sourceState.error="";
    delete sourceState.files[type];sourceState.query="";renderSource();
    if(file.size>2000000){sourceState.error="Tệp vượt giới hạn 2 MB.";renderSource();return;}
    file.text().then(function(content){
      if(generation!==sourceState.generation)return;
      var rows=parseProductCsv(content);if(type==="haravan")rows=projectHaravan(rows);var idx=sourceHeader(rows,type);
      if(idx<0)throw Error("Tiêu đề không khớp tab đã chọn. Kiểm tra đúng CSV xuất từ bảng sản phẩm.");
      sourceState.files[type]={name:file.name,rows:rows,header:idx,loadedAt:new Date().toISOString()};sourceState.query="";renderSource();
    }).catch(function(err){if(generation!==sourceState.generation)return;sourceState.error=String(err.message||"Không đọc được CSV.");renderSource();});
  }


  // Public-facing snapshot only; no internal price list or QC approval is asserted.
  var websiteCatalog=[["R01","Dương","duong","R01-RUB-RED","6.690.000 ₫","Ruby tự nhiên đỏ, Oval 5,4 × 3,5 mm; Exceptional, xuất xứ Quỳ Châu (Nghệ An); có “ván mây” tự nhiên; 6 Moissanite; mạ vàng hoặc Palladium + Rhodium; 19 mặt vát."],["R01","Dương","duong","R01-RUB-LOTUS","6.690.000 ₫","Ruby tự nhiên hồng hoa sen, Oval 5,4 × 3,5 mm; Exceptional, Quỳ Châu (Nghệ An); 6 Moissanite; mạ vàng hoặc Palladium + Rhodium; 19 mặt vát."],["R02","Thầm","tham","R02-SAP-MIX","2.490.000 ₫","Sapphire tự nhiên phối màu ngẫu nhiên, Round 1,5 mm, nhận chìm phẳng (Flush Setting) ở mặt trong; Selected; 18 mặt vát; 5,15 g tham khảo."],["R03","Lượn","luon","Chưa hiển thị","3.590.000 ₫","Sapphire tự nhiên xanh lá, Marquise 5,4 × 2,7 × 2,5 mm; Elevated, Krông Năng (Đắk Lắk); 45 mặt vát. Mã trong sheet: R03-SAP-GREEN."],["R03","Lượn","luon","Chưa hiển thị","3.390.000 ₫","Spinel tự nhiên xanh dương, Marquise 5,4 × 2,7 × 2,5 mm; Selected; 45 mặt vát. Mã trong sheet: R03-SPI-BLUE."],["R04","Sắc","sac","Chưa hiển thị","2.590.000 ₫","Garnet Rhodolite tự nhiên hồng tím, Oval 5,0 × 3,0 × 2,5 mm; Selected; 18 mặt vát. Mã trong sheet: R04-GAR-RHODOLITE."],["R04","Sắc","sac","Chưa hiển thị","2.990.000 ₫","Spinel tự nhiên trắng hồng, Oval 5,0 × 3,0 × 2,5 mm; Selected. Mã trong sheet: R04-SPI-WHITEPINK."],["R04","Sắc","sac","Chưa hiển thị","3.190.000 ₫","Sapphire tự nhiên xanh lá, Oval 5,0 × 3,0 × 2,5 mm; Elevated, Krông Năng (Đắk Lắk). Mã trong sheet: R04-SAP-GREEN."],["R05","Đan","dan","Chưa hiển thị","3.390.000 ₫","Spinel tự nhiên trắng hồng (website ghi “Trắng phớt hồng”), Marquise 5,4 × 2,7 × 2,5 mm; Selected; 3,31 g. Mã trong sheet: R05-SPI-LIGHTPINK. Thiết kế duy nhất đang hiển thị còn hàng."],["R05","Đan","dan","Chưa hiển thị","3.690.000 ₫","Spinel tự nhiên đỏ, Marquise 5,4 × 2,7 × 2,5 mm; Selected; 3 Moissanite; 3,31 g. Mã trong sheet: R05-SPI-RED."],["R06","Ánh","anh","Chưa hiển thị","4.290.000 ₫","Sapphire tự nhiên xanh lá, Oval 5,4 × 3,5 × 2,7 mm; Selected; 24 mặt vát khoảng 2 mm."],["R06","Ánh","anh","Chưa hiển thị","4.290.000 ₫","Sapphire tự nhiên vàng, Oval 5,4 × 3,5 × 2,7 mm; Selected; 24 mặt vát khoảng 2 mm."],["N01","An","an","Chưa hiển thị","3.890.000 ₫","Topaz tự nhiên Swiss Blue, Pear 8,0 × 5,5 × 3,8 mm; Selected; 2 Moissanite. Mã trong sheet: N01-TOP-SWI."],["N01","An","an","Chưa hiển thị","3.890.000 ₫","Peridot tự nhiên xanh lá mạ, Pear 8,0 × 5,5 × 3,8 mm; Selected; 2 Moissanite. Mã trong sheet: N01-PER-LIME."],["N02","Giao","giao","N02-NO-CENTER","1.990.000 ₫","Thiết kế không có đá chủ; 6 Moissanite (đá nhân tạo); 3 mặt vát khoảng 2 mm; 2,98 g."],["N03","Tĩnh","tinh","N03-AQU-SKY","2.790.000 ₫","Topaz tự nhiên xanh da trời, Oval 7,0 × 5,0 × 3,6 mm; Selected. Sheet dùng mã N03-TOP-SKY."],["N03","Tĩnh","tinh","N03-AME-PURPLE","2.790.000 ₫","Amethyst tự nhiên tím, Oval 7,0 × 5,0 × 3,6 mm; Selected."],["N04","Hạt Nắng","hat-nang","N04-SAP-SONGAE","8.890.000 ₫","Sapphire tự nhiên sắc Songae, Oval 5,4 × 3,5 × 2,7 mm; Elevated; 97 Moissanite đính pavé; 640 mặt vát; 15,0 g. Sheet ghi HÀNG ĐẶT TRƯỚC."],["N04","Hạt Nắng","hat-nang","N04-SAP-ROYAL","8.890.000 ₫","Sapphire tự nhiên Royal Blue, Oval 5,4 × 3,5 × 2,7 mm; Elevated; 97 Moissanite đính pavé; 640 mặt vát; 15,0 g."],["N05","Yên","yen","N05-PER-LIME","4.090.000 ₫","Peridot tự nhiên xanh lá mạ, Pear 8,0 × 5,5 × 3,8 mm; Selected; 3 Moissanite; 4,70 g."],["N05","Yên","yen","N05-PER-LONDON","3.890.000 ₫","Topaz tự nhiên London Blue, Pear 8,0 × 5,5 × 3,8 mm; Selected; 3 Moissanite. Sheet dùng mã N05-TOP-LONDON."],["B03","Ban Mai","ban-mai","B03-MIX-TRIO","6.790.000 ₫","Website hiển thị một phiên bản. Sheet hiện tách hai biến thể: B03-CIT-ORA (Citrine Palmeira cam vàng + 4 Citrine vàng) và B03-GAR-RED (Garnet đỏ + 4 Garnet đỏ hồng); 6 Moissanite; mạ vàng; 378 mặt vát."],["B04","Sóng","song","B04-SPI-ROSEPINK","5.690.000 ₫","Spinel tự nhiên đỏ hồng pastel, Oval 6,0 × 4,0 × 3,0 mm; Elevated, Lục Yên; mạ Palladium + Rhodium; bạc 930‰; 26 mặt vát."],["B05","1314","1314","B05-GAR-REDPINK","5.201.314 ₫","Garnet tự nhiên đỏ hồng, Oval 8,0 × 5,5 × 4,0 mm; Selected; mạ vàng hoặc Palladium + Rhodium; 192 mặt vát."],["B05","1314","1314","B05-AME-PURPLE","5.201.314 ₫","Amethyst tự nhiên tím, Oval 8,0 × 5,5 × 4,0 mm; Selected; mạ vàng hoặc Palladium + Rhodium; 192 mặt vát."],["B06","Nhịp","nhip","B06-TOP-SWISS","4.690.000 ₫","Topaz tự nhiên Swiss Blue, Oval 6,0 × 4,0 × 3,0 mm; Selected; 12 Moissanite; mạ Palladium + Rhodium."],["B06","Nhịp","nhip","B06-AME-PURPLE","4.690.000 ₫","Amethyst tự nhiên tím, Oval 6,0 × 4,0 × 3,0 mm; Selected; 12 Moissanite; mạ Palladium + Rhodium."],["C01","Đan & Dương","dan-duong","C01-01","9.880.000 ₫","Combo nhẫn Đan (Spinel đỏ) + Dương (Ruby đỏ) theo sheet; tiết kiệm 500.000 ₫ so với tổng giá lẻ 10.380.000 ₫."]];
  var websitePolicies=[["Voucher tư vấn","8% · 3 ngày · một mã mỗi số điện thoại khi liên hệ tư vấn","faq","Thanh thông báo website ghi “GIẢM 8% khi liên hệ tư vấn”. Không cộng dồn với combo; xác nhận tổng giá và điều kiện tại checkout."],["Giao hàng","Miễn phí giao tiêu chuẩn trong nước","chinh-sach-giao-hang","24–48 giờ làm việc chuẩn bị hàng sẵn; vận chuyển 1–2 hoặc 3–5 ngày làm việc. Ahamove/đối tác; quốc tế qua Client Care, phí xác nhận riêng, thuế/phí hải quan do người nhận chịu; được mở hộp kiểm hàng trước ký nhận."],["Đổi trả","48 giờ TP.HCM · hoàn tiền 24 giờ có điều kiện","chinh-sach-doi-tra","Trả do chưa phù hợp chỉ TP.HCM, nhân viên kiểm tra tại địa chỉ nhận; báo trong 24 giờ đầu được hoàn trong 24 giờ kể từ lúc thông báo nếu đủ điều kiện; 24–48 giờ hoàn sau kiểm tra. Made-to-Order/custom/khắc/chỉnh size riêng loại trừ lý do chưa phù hợp. Sai/thiếu/hư khi nhận toàn quốc báo 48 giờ, gửi lại 14 ngày."],["Bảo hành & COLORA Care","24 tháng · mạ lại lần đầu miễn phí","chinh-sach-bao-hanh","Lỗi vật liệu/kết cấu/chế tác: kiểm tra 3 ngày làm việc, sửa 5–7 ngày sau xác nhận, vận chuyển hai chiều miễn phí. Kiểm tra + vệ sinh cơ bản miễn phí 24 tháng; mạ lại MIỄN PHÍ lần đầu cho mỗi sản phẩm trong 24 tháng, các lần sau báo phí. Đánh bóng sâu, sửa biến dạng, thay linh kiện/đá báo phí trước."],["Thanh toán","Chuyển khoản, VNQR, MoMo (Ví Trả Sau), ShopeePay (SPayLater)","chinh-sach-thanh-toan","Cập nhật 06/12/2026. Trả đủ hoặc đặt cọc; đơn cọc trả phần còn lại cho đơn vị giao hàng khi nhận. Chỉ nhận chuyển khoản vào tài khoản đứng tên công ty; không yêu cầu OTP, mật khẩu, thông tin thẻ. Điều kiện Ví Trả Sau/SPayLater do MoMo/ShopeePay quy định. Hoàn đầy đủ cọc nếu COLORA không thực hiện được đơn."],["Khiếu nại","Xác nhận tiếp nhận trong 3 ngày làm việc","phan-anh-khieu-nai","TP.HCM trả hàng phản hồi 24 giờ; đơn/thanh toán 5 ngày làm việc, giao/thất lạc 7 ngày dự kiến, kiểm tra lỗi 3 ngày làm việc từ khi nhận sản phẩm."],["Điều khoản","VND đã gồm VAT; giá báo trước khi đặt","dieu-khoan-dich-vu","Sai sót rõ ràng về giá/thông số thông báo trước khi xử lý; không hứa giá cũ hoặc phí chưa xác nhận. Đá tự nhiên khác biệt sắc độ, độ trong, bao thể không phải lỗi khi đã công bố đúng."],["Chứng nhận đá","Certificate of Authenticity cho mọi sản phẩm","faq","Không phải chứng thư phòng lab. COLORA hỗ trợ kiểm định cho dòng sản phẩm từ 5.000.000 ₫ trở lên; xác nhận tài liệu hiện có với Product trước khi hứa."]];
  var websiteIssues={"R01":"Sheet ghi kích thước đá R01-RUB-RED 5,4 × 3,5 × 1,8 mm (biến thể hồng 2,7 mm) và trọng lượng cột 3,97 g khác mô tả 4,97 g. Xác minh trước khi báo số đo/trọng lượng.","R03":"Website thiếu SKU biến thể và tên biến thể hiện “Default Title / …”; trọng lượng sheet 4,92 g khác mô tả 4,18 g.","R04":"Website thiếu SKU; trọng lượng sheet 2,56 g khác mô tả 3,30 g.","R05":"Website thiếu SKU biến thể; tên màu website “Trắng phớt hồng” khác sheet “Trắng hồng”.","R06":"Website thiếu SKU; sheet dùng chung mã R06-SAP-MIX cho cả hai màu (cần mã riêng); tên biến thể website thiếu dấu ngoặc “Sapphire (Vàng”; trọng lượng sheet 3,72 g khác mô tả 5,42 g.","N01":"Website thiếu SKU biến thể; sheet ghi finish theo biến thể (Topaz: Rhodium, Peridot: mạ vàng) nhưng mô tả ghi cả hai finish. Xác nhận finish trước khi báo.","N03":"Mã website N03-AQU-SKY khác sheet N03-TOP-SKY (đá là Topaz).","N04":"Biến thể Songae ghi HÀNG ĐẶT TRƯỚC trong sheet; xác nhận thời gian chế tác trước khi nhận đơn.","N05":"Mã website N05-PER-LONDON khác sheet N05-TOP-LONDON (đá là Topaz).","B03":"Website một mã B03-MIX-TRIO; sheet đã tách B03-CIT-ORA và B03-GAR-RED. Không báo cấu hình đá khi chưa thống nhất.","C01":"Website chỉ có C01-01; sheet có C01-01 đến C01-04 (9.580.000–9.880.000 ₫ tùy màu Đan và Dương)."};
  // Retail commercial projection; no stock, cost, treatment records or QC approvals.
  var retailSnapshotDate="28/12/2026";
  var retailSnapshot=[
  [
    "B03",
    "Ban Mai",
    "ban-mai",
    "B03-AGG-CIT-OV-52",
    6790000,
    "Đá chủ: 1 viên Citrine Palmeira tự nhiên, sắc cam vàng, giác cắt Oval\nĐá phụ: 4 viên Citrine tự nhiên, sắc vàng, giác cắt Marquise\nCấp độ tuyển chọn: Selected\nĐá trang trí: 25 viên Kim cương Moissanite 0.9mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰)\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: 378 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: đá chủ 8,1 × 5,4 × 2,7 mm; đá phụ 4,0 × 2,0 × 2,0 mm\nTrọng lượng tham khảo: 4,66 g",
    "52\n(có thể tuỳ chỉnh tăng size)"
  ],
  [
    "B03",
    "Ban Mai",
    "ban-mai",
    "B03-AGG-GAR-OV-52",
    6790000,
    "Đá chủ: 1 viên Garnet tự nhiên, sắc đỏ, giác cắt Oval\nĐá phụ: 4 viên Garnet tự nhiên, sắc đỏ hồng, giác cắt Marquise\nCấp độ tuyển chọn: Selected\nĐá trang trí: 25 viên Kim cương Moissanite 0.9mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰)\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: 378 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: đá chủ 8,1 × 5,4 × 2,7 mm; đá phụ 4,0 × 2,0 × 2,0 mm\nTrọng lượng tham khảo: 4,66 g",
    "52\n(có thể tuỳ chỉnh tăng size)"
  ],
  [
    "B04",
    "Sóng",
    "song",
    "B04-AGP-SPI-OV-62",
    5690000,
    "Đá chủ: Spinel tự nhiên, sắc đỏ hồng pastel, giác cắt Oval\nCấp độ tuyển chọn: Elevated\nXuất xứ: Lục Yên, Việt Nam\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 26 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 6,0 × 4,0 × 3,0 mm\nTrọng lượng tham khảo: 17,73 g",
    "62"
  ],
  [
    "B05",
    "1314",
    "1314",
    "B05-AGP-GAR-OV-52",
    5201314,
    "Đá chủ: Garnet tự nhiên, sắc đỏ hồng, giác cắt Oval\nCấp độ tuyển chọn: Selected\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰)\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 192 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 8,0 × 5,5 × 4,0 mm\nTrọng lượng tham khảo: 9,00 g",
    "52"
  ],
  [
    "B05",
    "1314",
    "1314",
    "B05-AGG-AME-OV-52",
    5201314,
    "Đá chủ: Amethyst tự nhiên, sắc tím, giác cắt Oval\nCấp độ tuyển chọn: Selected\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰)\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: 192 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 8,0 × 5,5 × 4,0 mm\nTrọng lượng tham khảo: 9,00 g",
    "52"
  ],
  [
    "B06",
    "Nhịp",
    "nhip",
    "B06-AGG-TOP-OV-52",
    4690000,
    "Đá chủ: Topaz tự nhiên, sắc Swiss Blue, giác cắt Oval\nCấp độ tuyển chọn: Selected\nĐá trang trí: 8 viên Kim cương Moissanite 1.0mm và 4 viên 1.1mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰), phối cùng bạc Sterling (925‰) ở những chi tiết phù hợp\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: 8 mặt vát kim loại (khoảng 2 mm mỗi mặt), Faceting kết hợp Bright-cutting\nKích thước đá: 6,0 × 4,0 × 3,0 mm\nTrọng lượng tham khảo: 2,91 g",
    "52\n(có thể tuỳ chỉnh tăng size)"
  ],
  [
    "B06",
    "Nhịp",
    "nhip",
    "B06-AGP-AME-OV-52",
    4690000,
    "Đá chủ: Amethyst tự nhiên, sắc tím, giác cắt Oval\nCấp độ tuyển chọn: Selected\nĐá trang trí: 8 viên Kim cương Moissanite 1.0mm và 4 viên 1.1mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰), phối cùng bạc Sterling (925‰) ở những chi tiết phù hợp\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 8 mặt vát kim loại (khoảng 2 mm mỗi mặt), Faceting kết hợp Bright-cutting\nKích thước đá: 6,0 × 4,0 × 3,0 mm\nTrọng lượng tham khảo: 2,91 g",
    "52\n(có thể tuỳ chỉnh tăng size)"
  ],
  [
    "N01",
    "An",
    "an",
    "N01-AGP-TOP-PE-OS",
    3890000,
    "Đá chủ: Topaz tự nhiên, sắc Swiss Blue, giác cắt Pear\nCấp độ tuyển chọn: Selected\nĐá trang trí: 2 viên Kim cương Moissanite 1.2mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰), phối cùng bạc Sterling (925‰) ở những chi tiết phù hợp\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nKích thước đá: 8,0 × 5,5 × 3,8 mm\nTrọng lượng tham khảo: 3,88 g",
    "OS"
  ],
  [
    "N01",
    "An",
    "an",
    "N01-AGG-PER-PE-OS",
    3890000,
    "Đá chủ: Peridot tự nhiên, sắc xanh lá mạ, giác cắt Pear\nCấp độ tuyển chọn: Selected\nĐá trang trí: 2 viên Kim cương Moissanite 1.2mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰), phối cùng bạc Sterling (925‰) ở những chi tiết phù hợp\nHoàn thiện: 18K Gold-plated + Nano\nKích thước đá: 8,0 × 5,5 × 3,8 mm\nTrọng lượng tham khảo: 3,88 g",
    "OS"
  ],
  [
    "N02",
    "Giao",
    "giao",
    "N02-AGG-NONE-NA-OS",
    1990000,
    "Đá trang trí: 4 viên Kim cương Moissanite 1.1mm và 2 viên 1.5mm (nhân tạo), thiết kế không có đá chủ\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰), phối cùng bạc Sterling (925‰) ở những chi tiết phù hợp\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: 3 mặt vát kim loại (khoảng 2 mm mỗi mặt), Faceting kết hợp Bright-cutting\nTrọng lượng tham khảo: 2,98 g",
    "OS"
  ],
  [
    "N02",
    "Giao",
    "giao",
    "N02-AGP-NONE-NA-OS",
    1990000,
    "Đá trang trí: 4 viên Kim cương Moissanite 1.1mm và 2 viên 1.5mm (nhân tạo), thiết kế không có đá chủ\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰), phối cùng bạc Sterling (925‰) ở những chi tiết phù hợp\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 3 mặt vát kim loại (khoảng 2 mm mỗi mặt), Faceting kết hợp Bright-cutting\nTrọng lượng tham khảo: 2,98 g",
    "OS"
  ],
  [
    "N03",
    "Tĩnh",
    "tinh",
    "N03-AGP-TOP-OV-OS",
    2790000,
    "Đá chủ: Topaz tự nhiên, sắc xanh da trời, giác cắt Oval\nCấp độ tuyển chọn: Selected\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰), phối cùng bạc Sterling (925‰) ở những chi tiết phù hợp\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nKích thước đá: 7,0 × 5,0 × 3,6 mm\nTrọng lượng tham khảo: 3,90 g",
    "OS"
  ],
  [
    "N03",
    "Tĩnh",
    "tinh",
    "N03-AGP-AME-OV-OS",
    2790000,
    "Đá chủ: Amethyst tự nhiên, sắc tím, giác cắt Oval\nCấp độ tuyển chọn: Selected\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰), phối cùng bạc Sterling (925‰) ở những chi tiết phù hợp\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nKích thước đá: 7,0 × 5,0 × 3,6 mm\nTrọng lượng tham khảo: 3,90 g",
    "OS"
  ],
  [
    "N04",
    "Hạt nắng",
    "hat-nang",
    "N04-AGG-SAPSONGAE-OV-OS",
    8890000,
    "Đá chủ: Sapphire tự nhiên, sắc Songae, giác cắt Oval\nCấp độ tuyển chọn: Elevated\nĐá trang trí: 73 viên Kim cương Moissanite 0.9mm và 84 viên 1.0mm (nhân tạo), đính pavé\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: 640 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 5,4 × 3,5 × 2,7 mm\nTrọng lượng tham khảo: 22,23 g",
    "OS"
  ],
  [
    "N04",
    "Hạt nắng",
    "hat-nang",
    "N04-AGG-SAPROYAL-OV-OS",
    8890000,
    "Đá chủ: Sapphire tự nhiên, sắc Royal Blue, giác cắt Oval\nCấp độ tuyển chọn: Elevated\nĐá trang trí: 73 viên Kim cương Moissanite 0.9mm và 84 viên 1.0mm (nhân tạo), đính pavé\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: 640 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 5,4 × 3,5 × 2,7 mm\nTrọng lượng tham khảo: 22,23 g",
    "OS"
  ],
  [
    "N05",
    "Yên",
    "yen",
    "N05-AGG-TOP-PE-OS",
    3890000,
    "Đá chủ: Topaz tự nhiên, sắc London Blue, giác cắt Pear\nCấp độ tuyển chọn: Selected\nĐá trang trí: 3 viên Kim cương Moissanite 1.1mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰), phối cùng bạc Sterling (925‰) ở những chi tiết phù hợp\nHoàn thiện: 18K Gold-plated + Nano\nKích thước đá: 8,0 × 5,5 × 3,8 mm\nTrọng lượng tham khảo: 4,00 g",
    "OS"
  ],
  [
    "N05",
    "Yên",
    "yen",
    "N05-AGP-PER-PE-OS",
    4090000,
    "Đá chủ: Peridot tự nhiên, sắc xanh lá mạ, giác cắt Pear\nCấp độ tuyển chọn: Selected\nĐá trang trí: 3 viên Kim cương Moissanite 1.1mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, chủ đạo là hợp kim GENIA276 (930‰), phối cùng bạc Sterling (925‰) ở những chi tiết phù hợp\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nKích thước đá: 8,0 × 5,5 × 3,8 mm\nTrọng lượng tham khảo: 4,00 g",
    "OS"
  ],
  [
    "R01",
    "Dương",
    "duong",
    "R01-AGP-RUB-OV-6",
    6690000,
    "Đá chủ: Ruby tự nhiên, sắc đỏ, giác cắt Oval\nCấp độ tuyển chọn: Exceptional\nXuất xứ: Quỳ Châu, Nghệ An, Việt Nam\nĐặc điểm: có “ván mây”, những dải sương mờ tự nhiên, nên viên đá mờ nhẹ như làn khói\nĐá trang trí: 6 viên Kim cương Moissanite 0.9mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 19 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 5,4 × 3,5 × 1,8 mm\nTrọng lượng tham khảo: 4,00 g",
    "6"
  ],
  [
    "R01",
    "Dương",
    "duong",
    "R01-AGG-RUB-OV-6",
    6690000,
    "Đá chủ: Ruby tự nhiên, sắc hồng hoa sen, giác cắt Oval\nCấp độ tuyển chọn: Exceptional\nXuất xứ: Quỳ Châu, Nghệ An, Việt Nam\nĐặc điểm: có “ván mây”, những dải sương mờ tự nhiên, nên viên đá mờ nhẹ như làn khói\nĐá trang trí: 6 viên Kim cương Moissanite 0.9mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: 19 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 5,4 × 3,5 × 2,7 mm\nTrọng lượng tham khảo: 4,00 g",
    "6"
  ],
  [
    "R02",
    "Thầm",
    "tham",
    "R02-AGG-SAP-RD-6",
    2490000,
    "Đá chủ: Sapphire tự nhiên, phối màu ngẫu nhiên, giác cắt Round\nCấp độ tuyển chọn: Selected\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: 18 mặt vát kim loại, Faceting kết hợp Bright-cutting; đá nhận chìm phẳng (Flush Setting) ở mặt trong\nKích thước đá: 1,5 mm\nTrọng lượng tham khảo: 4,14 g",
    "6"
  ],
  [
    "R02",
    "Thầm",
    "tham",
    "R02-AGP-SAP-RD-6",
    2490000,
    "Đá chủ: Sapphire tự nhiên, phối màu ngẫu nhiên, giác cắt Round\nCấp độ tuyển chọn: Selected\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 18 mặt vát kim loại, Faceting kết hợp Bright-cutting; đá nhận chìm phẳng (Flush Setting) ở mặt trong\nKích thước đá: 1,5 mm\nTrọng lượng tham khảo: 4,14 g",
    "6"
  ],
  [
    "R03",
    "Lượn",
    "luon",
    "R03-AGP-SPI-MQ-6",
    3390000,
    "Đá chủ: Spinel tự nhiên, sắc xanh dương, giác cắt Marquise\nCấp độ tuyển chọn: Selected\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 45 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 5,4 × 2,7 × 2,5 mm\nTrọng lượng tham khảo: 3,70 g",
    "6"
  ],
  [
    "R03",
    "Lượn",
    "luon",
    "R03-AGG-SAP-MQ-6",
    3590000,
    "Đá chủ: Sapphire tự nhiên, sắc xanh lá, giác cắt Marquise\nCấp độ tuyển chọn: Elevated\nXuất xứ: Krông Năng, Đắk Lắk, Việt Nam\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: 45 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 5,4 × 2,7 × 2,5 mm\nTrọng lượng tham khảo: 3,70 g",
    "6"
  ],
  [
    "R03",
    "Lượn",
    "luon",
    "R03-AGP-TOP-MQ-12",
    3190000,
    "Đá chủ: Topaz tự nhiên, Xanh Swiss (Doraemon), giác cắt Marquise\nCấp độ tuyển chọn: Elevated\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 45 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 5,4 × 2,7 × 2,5 mm\nTrọng lượng tham khảo: 4,47 g",
    "12"
  ],
  [
    "R04",
    "Sắc",
    "sac",
    "R04-AGP-GAR-OV-6",
    2590000,
    "Đá chủ: Garnet Rhodolite tự nhiên, sắc hồng tím, giác cắt Oval\nCấp độ tuyển chọn: Selected\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 18 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 5,0 × 3,0 × 2,5 mm\nTrọng lượng tham khảo: 2,58 g",
    "6"
  ],
  [
    "R04",
    "Sắc",
    "sac",
    "R04-AGG-SPI-OV-6",
    2990000,
    "Đá chủ: Spinel tự nhiên, sắc trắng hồng, giác cắt Oval\nCấp độ tuyển chọn: Selected\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: 18 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 5,0 × 3,0 × 2,5 mm\nTrọng lượng tham khảo: 2,58 g",
    "6"
  ],
  [
    "R04",
    "Sắc",
    "sac",
    "R04-AGP-SAP-OV-6",
    3190000,
    "Đá chủ: Sapphire tự nhiên, sắc xanh lá, giác cắt Oval\nCấp độ tuyển chọn: Elevated\nXuất xứ: Krông Năng, Việt Nam\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 18 mặt vát kim loại, Faceting kết hợp Bright-cutting\nKích thước đá: 5,0 × 3,0 × 2,5 mm\nTrọng lượng tham khảo: 2,58 g",
    "6"
  ],
  [
    "R05",
    "Đan",
    "dan",
    "R05-AGG-SPI-MQ-6",
    3390000,
    "Đá chủ: Spinel tự nhiên, sắc trắng hồng, giác cắt Marquise\nCấp độ tuyển chọn: Selected\nĐá trang trí: 2 viên Kim cương Moissanite 0.9mm và 1 viên 1.0mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: 18K Gold-plated + Nano\nChế tác: Faceting kết hợp Bright-cutting\nKích thước đá: 5,4 × 2,7 × 2,5 mm\nTrọng lượng tham khảo: 3,72 g",
    "6"
  ],
  [
    "R05",
    "Đan",
    "dan",
    "R05-AGP-SPI-MQ-6",
    3690000,
    "Đá chủ: Spinel tự nhiên, sắc đỏ, giác cắt Marquise\nCấp độ tuyển chọn: Selected\nĐá trang trí: 2 viên Kim cương Moissanite 0.9mm và 1 viên 1.0mm (nhân tạo)\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: Faceting kết hợp Bright-cutting\nKích thước đá: 5,4 × 2,7 × 2,5 mm\nTrọng lượng tham khảo: 3,72 g",
    "6"
  ],
  [
    "R06",
    "Ánh",
    "anh",
    "R06-AGP-SAP-OV-6",
    4290000,
    "Đá chủ: Sapphire tự nhiên, sắc xanh lá, giác cắt Oval\nCấp độ tuyển chọn: Selected\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 24 mặt vát kim loại (khoảng 2 mm mỗi mặt), Faceting kết hợp Bright-cutting\nKích thước đá: 5,4 × 3,5 × 2,7 mm\nTrọng lượng tham khảo: 4,87 g",
    "6"
  ],
  [
    "R06",
    "Ánh",
    "anh",
    "R06-AGP-SAP-OV-6",
    4290000,
    "Đá chủ: Sapphire tự nhiên, sắc vàng, giác cắt Oval\nCấp độ tuyển chọn: Selected\nChất liệu: Bạc COLORA SILVER, hợp kim bạc 930‰\nHoàn thiện: Mạ Palladium + Rhodium, phủ Nano\nChế tác: 24 mặt vát kim loại (khoảng 2 mm mỗi mặt), Faceting kết hợp Bright-cutting\nKích thước đá: 5,4 × 3,5 × 2,7 mm\nTrọng lượng tham khảo: 4,87 g",
    "6"
  ]
];
  // Inventory is read only from a staff member's locally imported retail CSV.
  // No inventory quantities are put in GitHub, the public search index or localStorage.
  function inventoryForSku(rows,headerIndex,sku){
    if(!rows||headerIndex<0)return null;
    var keys=rows[headerIndex].map(function(v){return String(v).trim().toLowerCase();});
    var si=keys.indexOf("sku con (mã mới)"),ti=keys.indexOf("tồn kho");
    if(si<0||ti<0)return null;
    var matches=rows.slice(headerIndex+1).filter(function(r){return String(r[si]||"").trim().toUpperCase()===String(sku).toUpperCase();});
    if(matches.length!==1)return null;
    var value=String(matches[0][ti]??"").trim();
    return /^\d+$/.test(value)?Number(value):null;
  }
  function inventoryLabel(sku){
    var item=sourceState.files.retail;
    if(!item)return "Tồn kho: nạp CSV SP Lẻ để xem";
    var n=inventoryForSku(item.rows,item.header,sku);
    return n===null?"Tồn kho: kiểm tra dòng CSV / SKU trùng":"Tồn kho theo CSV đã nạp: "+n;
  }
  function retailCatalogPanel(){
    var groups=Object.create(null), count=Object.create(null);
    retailSnapshot.forEach(function(a){(groups[a[0]]||(groups[a[0]]=[])).push(a);count[a[3]]=(count[a[3]]||0)+1;});
    var currency=function(n){return n.toLocaleString("vi-VN")+" ₫";};
    return '<article class="ops-panel" style="margin:20px 0"><p class="eyebrow">RETAIL PRODUCT REFERENCE · '+h(retailSnapshotDate)+'</p><h2>'+Object.keys(groups).length+' thiết kế, '+retailSnapshot.length+' biến thể lẻ</h2><p>Nguồn: COLORA SẢN PHẨM – Giá sản phẩm (lẻ), '+h(retailSnapshotDate)+'. Giữ nguyên giá áp dụng theo sheet; SKU, kích thước và mô tả dành cho website. Tồn kho được hiển thị từ CSV SP Lẻ nạp riêng trong phiên trình duyệt (không lưu công khai). Không phải giá checkout trực tiếp hay hồ sơ QC đã duyệt. Với SKU trùng, cần xác nhận màu đá và mã riêng trước khi nhận đơn.</p><div class="resource-grid">'+Object.keys(groups).map(function(k){
      var variants=groups[k];
      return '<details class="resource-card"><summary><strong>'+h(variants[0][1])+'</strong> · '+h(k)+' · '+variants.length+' biến thể</summary>'+variants.map(function(a){return '<section style="margin-top:16px"><p class="eyebrow">'+h(a[3])+'</p><p><strong>'+h(currency(a[4]))+'</strong> · Size '+h(a[6])+'</p><p class="care-note">'+h(inventoryLabel(a[3]))+'</p>'+(count[a[3]]>1?'<p class="notice"><strong>SKU trùng:</strong> phân biệt theo màu đá; chờ xác nhận mã riêng.</p>':'')+'<p>'+h(a[5]).replace(/\n/g,"<br>")+'</p></section>';}).join("")+'<a href="https://colora.vn/products/'+h(variants[0][2])+'" target="_blank" rel="noopener noreferrer">Mở trang sản phẩm ↗</a></details>';
    }).join("")+'</div></article>';
  }
  function websiteCatalogPanel(){
    return '<article class="ops-panel" style="margin:20px 0"><p class="eyebrow">WEBSITE REFERENCE · 15/12/2026</p><h2>15 thiết kế, 27 biến thể và combo Đan &amp; Dương trên colora.vn</h2><p>Giá và mã lấy từ colora.vn ngày 15/12/2026, đối chiếu sheet COLORA SẢN PHẨM (sửa 14/12/2026): giá 27/27 biến thể khớp sheet. Khi website và sheet khác nhau, sheet là nguồn đúng. Đây là ảnh chụp thông tin công khai tại thời điểm đối chiếu, không phải tồn kho, giá báo tự động hay hồ sơ QC. Giá có thể khác nguồn được phân quyền; thiếu mã, giá liên hệ hoặc mâu thuẫn cấu hình phải chuyển người phụ trách. Không coi trùng mã là trùng hồ sơ. Kiểm tra đúng biến thể và checkout trước khi báo; nếu sai khác, chuyển người phụ trách, không tự chọn giá.</p><div class="resource-grid">'+websiteCatalog.map(function(a){return '<div class="resource-card"><p class="eyebrow">'+h(a[0])+' · '+h(a[3])+'</p><h3>'+h(a[1])+'</h3><p><strong>'+h(a[4])+'</strong> · Giá website lúc đối chiếu</p><p>'+h(a[5])+'</p>'+(websiteIssues[a[0]]?'<p class="notice"><strong>Chưa đủ căn cứ báo giá/kỹ thuật:</strong> '+h(websiteIssues[a[0]])+'</p>':'')+'<a href="https://colora.vn/products/'+h(a[2])+'" target="_blank" rel="noopener noreferrer">Mở trang sản phẩm ↗</a></div>';}).join("")+'</div></article>';
  }
  function websitePolicyPanel(){
    return '<article class="ops-panel" style="margin:20px 0"><p class="eyebrow">PUBLIC WEBSITE · 15/12/2026</p><h2>Chính sách và ưu đãi hiện công bố</h2><p>Chính sách giao hàng, đổi trả, bảo hành, khiếu nại, điều khoản ghi cập nhật 24/11/2026 (bảo hành đã bổ sung mạ lại lần đầu miễn phí); chính sách thanh toán cập nhật 06/12/2026. Đối chiếu ngày 15/12/2026. Đây là bản tham chiếu công khai, không xác nhận phê duyệt QC nội bộ hoặc ngày hiệu lực khác ngày cập nhật. Kiểm tra chính sách áp dụng theo đơn và nguồn trực tiếp.</p><div class="resource-grid">'+websitePolicies.map(function(a){return '<div class="resource-card"><h3>'+h(a[0])+'</h3><p><strong>'+h(a[1])+'</strong></p><p>'+h(a[3])+'</p><a href="https://colora.vn/pages/'+h(a[2])+'" target="_blank" rel="noopener noreferrer">Mở chính sách ↗</a></div>';}).join("")+'</div></article>';
  }

  function catalog(){
    var p=products();
    var cards=p.map(function(x){
      return '<a class="lesson-card" href="#/product/'+encodeURIComponent(x.sku)+'"><div class="lesson-top"><span class="lesson-no">◈</span><span class="lesson-status">ĐÃ DUYỆT CÔNG KHAI</span></div><p class="lesson-tag">'+h(x.category||"Trang sức")+' · '+h(x.sku)+'</p><h3>'+h(x.name)+'</h3><p>'+h(x.summary||"Thông tin công khai đã được kiểm tra theo hồ sơ sản phẩm.")+'</p><div class="lesson-bottom"><span>Version '+h(x.revision)+'</span><b>Xem thông tin ↗</b></div></a>';
    }).join("");
    return page(title("PRODUCT KNOWLEDGE & SOURCE CHECK","Thư viện sản phẩm & đối chiếu giá","Ba lớp tách biệt: dữ liệu lẻ cập nhật và tham chiếu công khai lịch sử, CSV nạp cục bộ, hồ sơ đã duyệt. Không dùng giá tham chiếu thay báo giá hoặc hồ sơ QC.")+
      notice('<strong>Giới hạn nguồn:</strong> GitHub Pages là public. Các SKU được đóng gói trong mã nguồn là thông tin công khai; CSV nạp cục bộ chỉ dùng trong phiên trình duyệt. Không đưa BOM mật, giá nhập, số lô, dữ liệu cá nhân hay thông tin chưa được COLORA duyệt vào repository.')+
      retailCatalogPanel()+websitePolicyPanel()+'<details style="margin:20px 0"><summary>Tham chiếu lịch sử colora.vn · 15/12/2026 (không dùng báo giá hiện tại)</summary>'+websiteCatalogPanel()+'</details>'+sourcePanel()+
      '<div class="ops-summary"><div><strong>'+p.length+'</strong><span>Hồ sơ SKU đã duyệt</span></div><div><strong>'+policies().length+'</strong><span>Phiên bản chính sách đã duyệt</span></div><div><strong>7</strong><span>Nhóm chứng cứ bắt buộc</span></div></div>'+
      (p.length?'<div class="lesson-grid">'+cards+'</div>':'<div class="ops-empty"><span class="ops-emblem">◇</span><h2>Chưa có SKU đã được phê duyệt công khai.</h2><p>Không có sản phẩm hư cấu hay thông số giả định. Hệ thống đang chờ bản trích xuất thông tin được Product/QC và người phụ trách phê duyệt để xuất bản.</p><a class="btn btn-navy" href="#/release">Xem quy trình phê duyệt ↗</a></div>')+
      '<div class="insight-band"><div><h3>From source to trust.</h3><p>Nguồn QC/BOM được lưu trong hệ thống riêng có phân quyền. Chỉ một bản thông tin công khai được phê duyệt mới đi vào Academy.</p></div><a class="btn btn-ghost" href="#/evidence">Xem 7 tiêu chuẩn chứng cứ ↗</a></div>');
  }
  function product(id){
    var p=products().find(function(x){return x.sku===id;});
    if(!p)return page('<button type="button" class="detail-back" data-ops-go="catalog">← Danh mục</button><div class="ops-empty"><h2>Không có hồ sơ được phép hiển thị.</h2><p>SKU không tồn tại trong danh mục công khai hoặc chưa qua cổng kiểm duyệt.</p><a class="btn btn-navy" href="#/catalog">Trở về danh mục</a></div>');
    var fields=[["Mã SKU",p.sku],["Danh mục",p.category],["Phiên bản",p.revision],["Ngày duyệt",p.approvedOn],["Vai trò duyệt",p.reviewerRole],["Đá",p.gemstone],["Kim loại",p.metal],["Finish",p.finish],["Hướng dẫn đeo",p.wearability],["Chăm sóc",p.care]];
    return page('<a class="detail-back" href="#/catalog">← Trở về danh mục</a><section class="detail-hero"><p class="eyebrow">PUBLIC APPROVED RECORD · '+h(p.sku)+'</p><h1>'+h(p.name)+'</h1><p>'+h(p.summary||"Thông tin công khai đã duyệt.")+'</p></section>'+
      '<article class="lesson-article" style="margin-top:20px"><h2>Thông số công khai đã duyệt</h2><div class="stone-properties">'+fields.map(function(f){return '<div><span>'+h(f[0])+'</span><strong>'+h(f[1]||"Không công bố")+'</strong></div>';}).join("")+'</div>'+
      '<h2 style="margin-top:27px">Thông tin được phép tư vấn</h2><ul class="check-list">'+p.claims.map(function(c){return '<li>'+h(c.text)+' (duyệt '+h(c.approvedOn)+')</li>';}).join("")+'</ul></article>'+
      notice('<strong>Phạm vi:</strong> Thông tin public này không thay thế phiếu QC gốc. Khi sản phẩm thay đá, lớp phủ, cấu trúc hoặc điều khoản, cần duyệt revision mới.'));
  }
  function release(){
    var steps=[
      ["01","Khóa thông tin SKU","Chọn biến thể thực tế, BOM, đá/treatment, finish, kích thước và ảnh theo mã."],
      ["02","QC xác minh","BOM, phiếu QC, kết quả kiểm tra, cảnh báo sử dụng và giới hạn treatment."],
      ["03","Duyệt nội dung công khai","Product, Client Care và Content đối chiếu wording; chỉ xuất bản những gì được phép chia sẻ."],
      ["04","Duyệt chính sách hiệu lực","Điều khoản bảo hành, đổi trả và giao nhận có ngày hiệu lực, người duyệt, đường dẫn truy cập thật."],
      ["05","Pull request và kiểm tra CI","Chỉnh public manifest, tạo PR và để kiểm tra cấu trúc/claim chạy; bắt buộc review theo ruleset GitHub."],
      ["06","Kiểm thử sau xuất bản","Mở trên Pages, đối chiếu với bản được duyệt, kiểm tra ảnh/URL, lịch rà soát nội dung."]
    ];
    var pol=policies();
    return page(title("CONTENT GOVERNANCE","Publication & Policy Control","Một quy trình xuất bản có kiểm chứng. CI giúp phát hiện sai cấu trúc, nhưng không thể tự xác định chứng từ QC hoặc quyết định phê duyệt có thật.")+
      notice('<strong>Hiện chưa có policy version được đưa vào manifest công khai.</strong> Các chính sách công khai đã truy cập và đối chiếu ngày 15/12/2026. Bản tham chiếu bên dưới tách biệt registry phê duyệt nội bộ.')+
      websitePolicyPanel()+
      '<div class="ops-steps">'+steps.map(function(a){return '<div class="ops-step"><span>'+a[0]+'</span><div><h3>'+h(a[1])+'</h3><p>'+h(a[2])+'</p></div></div>';}).join("")+'</div>'+
      '<div class="section-head"><div><h2>Policy release registry</h2><p>Chỉ các phiên bản đã phê duyệt, ngày hiệu lực rõ và URL công khai HTTPS.</p></div></div>'+
      (pol.length?'<div class="resource-grid">'+pol.map(function(x){return '<div class="resource-card"><p class="eyebrow">'+h(x.id)+'</p><h3>'+h(x.title)+'</h3><p>'+h(x.summary)+'</p><p>Version '+h(x.version)+' · hiệu lực '+h(x.effectiveOn)+'</p><a href="'+h(safeUrl(x.url))+'" rel="noopener noreferrer" target="_blank">Mở bản công bố ↗</a></div>';}).join("")+'</div>':
      '<div class="ops-empty"><h2>Chưa có phiên bản chính sách đã duyệt.</h2><p>Để tránh hứa sai với khách, cần người phụ trách xác nhận và đưa bản chính sách có ngày hiệu lực vào quy trình duyệt trước khi đăng tại đây.</p></div>')+
      '<div class="insight-band"><div><h3>No evidence, no promise.</h3><p>Code review không thay thế trách nhiệm phê duyệt nghiệp vụ hoặc bảo vệ dữ liệu.</p></div><a class="btn btn-ghost" href="https://github.com/lucasnguynn/CSKH-COLORA/blob/main/docs/PUBLISHING_GUIDE.md" target="_blank" rel="noopener noreferrer">Hướng dẫn xuất bản ↗</a></div>');
  }
  var risks=[
    {id:"unverified",text:"Đã đưa ra lời hứa kỹ thuật/chính sách khi chưa có chứng cứ hoặc thẩm quyền."},
    {id:"safety",text:"Đã khuyên khách tiếp tục đeo/tự sửa sản phẩm có dấu hiệu không an toàn."},
    {id:"privacy",text:"Đã tiết lộ hoặc yêu cầu dữ liệu cá nhân vượt mục đích cần thiết."}
  ];
  function review(){
    var c=I.situations.find(function(x){return x.id===state.scenarioId;});
    if(!c){
      return page(title("FACILITATOR ASSESSMENT","Review Lab","Dành cho người hướng dẫn chấm thủ công một buổi role-play giả định. Không có đăng nhập, không xác minh người chấm hay người học, không lưu dữ liệu lên máy chủ.")+
        notice('<strong>Không phải chứng chỉ nhân sự.</strong> Chỉ sử dụng câu trả lời giả định, không nhập tên, mã nhân viên, số điện thoại, mã đơn hàng hay dữ liệu khách thật.')+
        '<div class="roleplay-grid">'+I.situations.map(function(x){return '<button class="roleplay-card" type="button" data-ops-start="'+h(x.id)+'"><span class="eyebrow">REVIEW SCENARIO</span><h2>'+h(x.title)+'</h2><p>'+h(x.objective)+'</p><span>Chọn để chấm thủ công ↗</span></button>';}).join("")+'</div>');
    }
    var totals=score(),details=I.rubric.map(function(r){
      var v=state.ratings[r.id]||0;
      return '<div class="ops-rubric-row"><div><strong>'+h(r.name)+(r.critical?' *':'')+'</strong><p>'+h(r.detail)+'</p></div><label><span>Đánh giá 0-4</span><select data-ops-score="'+h(r.id)+'" aria-label="'+h(r.name)+'"><option value="0"'+(v===0?' selected':'')+'>0 - Chưa đạt</option><option value="1"'+(v===1?' selected':'')+'>1 - Yếu</option><option value="2"'+(v===2?' selected':'')+'>2 - Cần cải thiện</option><option value="3"'+(v===3?' selected':'')+'>3 - Tốt</option><option value="4"'+(v===4?' selected':'')+'>4 - Rất tốt</option></select><small>Trọng số '+r.weight+'%</small></label></div>';
    }).join("");
    var flagged=risks.map(function(r){return '<label class="ops-risk"><input type="checkbox" data-ops-risk="'+h(r.id)+'"'+(state.redFlags[r.id]?' checked':'')+'><span>'+h(r.text)+'</span></label>';}).join("");
    var result=state.scored?'<div class="ops-result"><strong>'+totals.points+'/100</strong><div><h3>'+(totals.meetsReference?"Đạt ngưỡng tham khảo của rubric.":"Cần coaching hoặc đánh giá lại.")+'</h3><p>'+(totals.missed.length?'Tiêu chí trọng yếu dưới 3/4: '+totals.missed.map(function(r){return h(r.name);}).join(", ")+'. ':'')+(totals.flagged.length?'Có '+totals.flagged.length+' cảnh báo nghiêm trọng. ':'')+'Không phải quyết định chứng nhận chính thức.</p></div></div>':"";
    return page('<button class="detail-back" type="button" data-ops-back="1">← Trở về chọn tình huống</button>'+
      title("FACILITATOR-LED ROLEPLAY","Đánh giá: "+c.title,"Rubric 6 tiêu chí, 100 điểm, có điều kiện trọng yếu. Người hướng dẫn nghe/đọc phản hồi giả định và đưa nhận định thủ công.")+
      notice('<strong>Vùng chấm thủ công, không có AI tự phân tích.</strong> Điểm chỉ tính từ lựa chọn của người chấm. Không nhập dữ liệu nhận dạng hoặc nội dung khách hàng thực tế; dữ liệu ở trang này chỉ nằm trong bộ nhớ phiên hiện tại.')+
      '<div class="ops-review-layout"><div><article class="ops-panel"><p class="eyebrow">SITUATION / CONTEXT</p><h2>'+h(c.title)+'</h2><p>'+h(c.context)+'</p><p><strong>Mục tiêu:</strong> '+h(c.objective)+'</p><p class="eyebrow">SCORING RUBRIC</p>'+details+'</article>'+
      '<article class="ops-panel"><p class="eyebrow">CRITICAL SAFETY FLAGS</p><h2>Rủi ro loại trừ</h2><p>Chọn nếu đã xảy ra trong bài role-play. Có bất kỳ mục nào được đánh dấu thì không đạt ngưỡng tham khảo, bất kể tổng điểm.</p>'+flagged+'</article>'+
      '<article class="ops-panel"><p class="eyebrow">REFLECTION / COACHING</p><h2>Nhận xét của người hướng dẫn</h2><label class="roleplay-label" for="ops-notes">Ghi nhận điểm cần cải thiện (không bao gồm thông tin cá nhân)</label><textarea class="roleplay-textarea" id="ops-notes" maxlength="1200" placeholder="Chỉ ghi nhận kỹ năng và hướng cải thiện, không có dữ liệu khách hoặc nhân viên thật...">'+h(state.notes)+'</textarea><p class="source-line">Ghi chú không được đưa vào tệp kết quả xuất ra và không được lưu trên máy chủ.</p>'+
      '<div class="progress-actions"><button type="button" class="btn btn-navy" data-ops-evaluate="1">Tính điểm rubric</button><button type="button" class="btn btn-ghost" data-ops-export="1"'+(!state.scored?' disabled':'')+'>Xuất phiếu không chứa PII (JSON)</button></div>'+result+'</article></div>'+
      '<aside class="roleplay-aside"><div class="aside-panel"><p class="eyebrow">THRESHOLD</p><h3>80/100 + Safety Gate</h3><p class="care-note">Các tiêu chí trọng yếu phải đạt tối thiểu 3/4 và không có cảnh báo nghiêm trọng. Đây là **ngưỡng tham khảo được đề xuất**, cần COLORA kiểm định sau pilot. Không dùng để ra quyết định nhân sự khi chưa có xác minh.</p><div class="rule-line"><span>Tiêu chí</span><strong>6</strong></div><div class="rule-line"><span>Tổng trọng số</span><strong>100%</strong></div><div class="rule-line"><span>Điểm tối đa</span><strong>100</strong></div></div></aside></div>');
  }
  function exportResult(){
    var c=I.situations.find(function(x){return x.id===state.scenarioId;});
    if(!state.scored||!c)return;
    var result=score();
    var item={type:"COLORA_FICTIONAL_ROLEPLAY_REVIEW",version:"2.1",scenarioId:c.id,rubric:I.rubric.map(function(r){return {id:r.id,weight:r.weight,rating:state.ratings[r.id]||0,critical:!!r.critical};}),flagIds:result.flagged,points:result.points,meetsSuggestedThreshold:result.meetsReference,evaluationMethod:"manual_unverified",savedAt:new Date().toISOString(),notice:"Local export; no identity validation; not HR certification; no answer text or personal data included."};
    var blob=new Blob([JSON.stringify(item,null,2)],{type:"application/json"});
    var uri=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=uri;a.download="colora-roleplay-review-anonymous.json";document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(uri);},500);
  }
  function rerender(){var main=document.getElementById("main-content");if(main)main.innerHTML=review();}
  function handleClick(e){
    if(e.target.closest("[data-product-source-clear]")){sourceState.generation++;sourceState.files=Object.create(null);sourceState.error="";sourceState.query="";renderSource();return true;}
    var x=e.target.closest("[data-ops-start]");
    if(x){state.scenarioId=x.dataset.opsStart;state.ratings={};state.redFlags={};state.scored=false;state.notes="";rerender();return true;}
    if(e.target.closest("[data-ops-back]")){state.scenarioId=null;state.scored=false;state.notes="";rerender();return true;}
    if(e.target.closest("[data-ops-evaluate]")){state.scored=true;rerender();return true;}
    if(e.target.closest("[data-ops-export]")){exportResult();return true;}
    var go=e.target.closest("[data-ops-go]");if(go){location.hash="#/"+go.dataset.opsGo;return true;}
    return false;
  }
  function handleChange(e){
    if(e.target.id==="product-source-tab"){if(sourceTabs.some(function(t){return t[0]===e.target.value;})){sourceState.generation++;sourceState.active=e.target.value;sourceState.query="";sourceState.error="";renderSource();}return true;}
    if(e.target.id==="product-source-file"){loadSourceFile(e.target.files&&e.target.files[0],sourceState.active);return true;}
    var a=e.target.closest("[data-ops-score]");
    if(a){state.ratings[a.dataset.opsScore]=Number(a.value)||0;state.scored=false;return true;}
    var b=e.target.closest("[data-ops-risk]");
    if(b){state.redFlags[b.dataset.opsRisk]=!!b.checked;state.scored=false;return true;}
    return false;
  }
  function handleInput(e){
    if(e.target.id==="product-source-search"){sourceState.query=String(e.target.value||"").slice(0,200);var box=document.getElementById("product-source-results");if(box)box.innerHTML=sourceResults();return true;}
    if(e.target.id==="ops-notes"){
      var s=String(e.target.value||"").slice(0,1200);
      state.notes=forbidden.test(s)?"":s;
      if(forbidden.test(s))e.target.value="";
      return true;
    }
    return false;
  }
  function render(name,id){
    if(name==="catalog")return catalog();
    if(name==="product")return product(id);
    if(name==="release")return release();
    if(name==="review")return review();
    return null;
  }
  window.COLORA_OPS={render:render,click:handleClick,change:handleChange,input:handleInput,score:score,approved:approved,approvedPolicy:approvedPolicy,parseProductCsv:parseProductCsv,sourceHeader:sourceHeader,comparePriceRows:comparePriceRows,inventoryForSku:inventoryForSku,retailCatalog:function(){return retailSnapshot.map(function(a){return a.slice();});},retailSnapshotDate:retailSnapshotDate,publicCatalog:function(){return websiteCatalog.map(function(a){return a.slice();});},parseVnd:parseVnd,auditComboRows:auditComboRows,projectHaravan:projectHaravan,reconcileHaravan:reconcileHaravan};
})();
