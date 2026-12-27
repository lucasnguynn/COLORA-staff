'use strict';
(function () {
  const modules = {
    learning: {title: 'Learning Studio', eyebrow: '01 / LEARNING', description: 'Thư viện học tập nội bộ. Một số nội dung còn chờ duyệt; kết quả bài thi hiện không phải chứng nhận năng lực chính thức.', url: './apps/learning/index.html'},
    'client-care': {title: 'Client Care Academy', eyebrow: '02 / CLIENT EXPERIENCE', description: 'Kiến thức và tình huống tư vấn mô phỏng. Khi tư vấn thật, đối chiếu chính sách và hồ sơ SKU đã được phê duyệt.', url: './apps/client-care/index.html'},
    qr: {title: 'QR Generator', eyebrow: '04 / CREATIVE TOOL', description: 'Tạo QR, xem trước và xuất PNG/SVG theo mẫu COLORA.', url: './apps/qr/index.html'},
    jd: {title: 'JD Library', eyebrow: '07 / SENIOR ACCESS', description: 'Soạn, quản lý và xuất mô tả công việc theo chuẩn COLORA. Dữ liệu được lưu trên chính trình duyệt này.', url: './apps/jd/index.html'}
  };
  // Role is part of the encrypted shell, not an access-control flag by
  // itself. Only Senior-encrypted HTML includes the actual bundled JD app.
  const isSenior=document.body.dataset.staffRole==='senior';
  const labels = {home:'Staff Workspace',library:'Resource Library',operations:'Operations Playbook','brand-guide':'Brand & Packaging',learning:'Learning Studio','client-care':'Client Care Academy',qr:'QR Generator','payment-qr':'Payment QR',signature:'Email Signature','email-templates':'Email Templates','mail-setup':'Cài đặt Email',jd:'JD Library'};
  const $$ = s => [...document.querySelectorAll(s)];
  const $ = id => document.getElementById(id);
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const sidebar=$('sidebar'), menuButton=$('mobile-menu'), shade=$('mobile-shade');
  let frame=$('module-frame');
  function freshModuleFrame(){
    // Switching from srcdoc to a normal src on the same iframe can leave
    // Chromium at about:blank due to overlapping navigation. Use a fresh
    // browsing context for each module to prevent that race.
    const next=document.createElement('iframe');
    next.id='module-frame';
    next.title='COLORA Application';
    next.setAttribute('referrerpolicy','no-referrer');
    next.setAttribute('loading','eager');
    frame.replaceWith(next);
    frame=next;
  }
  function closeMobile(){sidebar.classList.remove('open');shade.hidden=true;document.body.classList.remove('menu-open');menuButton.setAttribute('aria-expanded','false');}

  function isModuleName(view){return Object.prototype.hasOwnProperty.call(modules,view)}

  function navigate(view, initialDetail='') {
    if (!Object.prototype.hasOwnProperty.call(labels,view) || (view==='jd'&&!isSenior) || (view==='payment-qr'&&!$('payment-tool'))) view = 'home';
    window.COLORA_MODULE_HOST?.cleanup();
    window.COLORA_JD_WORKSPACE?.dispose();
    $('jd-workspace-controls').hidden=true;
    $('module').dataset.activeModule=isModuleName(view)?view:'';
    if(view!=='payment-qr'&& $('payment-tool')&&!$('payment-tool').hidden)clearPayment();
    ['dashboard','library-view','operations','brand-guide','module','signature-tool','payment-tool','email-templates','mail-guide'].forEach(id=>{if($(id))$(id).hidden=true;});
    const isModule=Object.prototype.hasOwnProperty.call(modules,view);
    if (isModule) {
      const data=modules[view];
      freshModuleFrame();
      $('module').hidden=false;
      $('module-title').textContent=data.title;
      $('module-eyebrow').textContent=data.eyebrow;
      $('module-description').textContent=data.description;
      frame.title=data.title;
      const controls=$('module-controls');
      const trackLabel=$('module-track-label');
      const expand=$('module-expand');
      if(view==='jd'){
        const packed=document.getElementById('bundled-jd');
        if(!isSenior || !packed)throw Error('JD is available only inside the encrypted Senior workspace');
        const markup=JSON.parse(packed.textContent);
        controls.hidden=true;
        trackLabel.hidden=true;
        expand.hidden=true;
        // The Senior envelope already decrypted JD source during the outer
        // login. srcdoc shares the Staff origin and retains local JD drafts.
        // No secret is placed into the URL, web storage, iframe, or logs.
        // A one-time migration gate prevents automatically exposing legacy
        // origin-wide JD drafts to whichever Senior account logs in first.
        // The original shared drafts are NEVER removed or overwritten.
        const mayOpen=window.COLORA_JD_STORAGE?.beforeMount(()=>navigate('jd'))!==false;
        $('module-open').hidden=true;
        $('module-hint').hidden=true;
        if(mayOpen){
          frame.removeAttribute('src');
          window.COLORA_JD_WORKSPACE?.mount(frame);
          frame.srcdoc=markup.replace('<base href="/apps/jd/">',
            '<base href="'+new URL('/apps/jd/',window.parent.location.origin).href+'">').trim();
          // A missing/delayed JD bridge should never leave a silent blank.
          $('module-status').textContent='Đang khởi tạo JD Library… Nếu nội dung chưa xuất hiện, hãy tải lại trang.';
          $('module-status').hidden=!!window.COLORA_JD_WORKSPACE?.mount;
        }else{
          $('module-status').hidden=true;
        }
      } else {
        const packed=document.getElementById('bundled-'+view);
        if(!packed)throw Error('Missing integrated Staff section: '+view);
        const childHTML=JSON.parse(packed.textContent);
        controls.hidden=view==='qr';
        trackLabel.hidden=view!=='client-care';
        expand.hidden=true;
        $('module-open').hidden=true;
        $('module-hint').hidden=true;
        // Each section uses one continuous Staff layout: no duplicate
        // sidebar, 2nd masthead, nested scroll area or external site URL.
        try{
          if(!window.COLORA_MODULE_HOST?.mount)throw Error('Module host unavailable');
          window.COLORA_MODULE_HOST.mount(
            view,frame,childHTML,
            $('module-subnav'),$('module-track'),$('module-status'),initialDetail
          );
        }catch(_error){
          // A runtime/URL error must not leave a seemingly successful but
          // empty page, or abort the rest of Staff navigation and breadcrumbs.
          $('module-subnav').replaceChildren();
          $('module-subnav').hidden=true;
          $('module-track').hidden=true;
          $('module-status').hidden=false;
          $('module-status').textContent='Không thể tải công cụ này. Vui lòng tải lại trang hoặc liên hệ quản trị COLORA.';
        }
      }
    } else {
      // Stop background module execution when using local tools.
      frame.removeAttribute('srcdoc');
      frame.removeAttribute('src');
      $('module-status').hidden=true;
      $(view==='home'?'dashboard':view==='library'?'library-view':view==='operations'?'operations':view==='brand-guide'?'brand-guide':view==='mail-setup'?'mail-guide':view==='email-templates'?'email-templates':view==='payment-qr'?'payment-tool':'signature-tool').hidden=false;
    }
    document.body.classList.remove('module-immersive');
    $('module-expand').setAttribute('aria-pressed','false');
    $('module-expand').textContent='Mở rộng ⤢';
    $('path-label').textContent=labels[view];
    $$('.nav-btn').forEach(btn=>{const selected=btn.dataset.view===view;btn.classList.toggle('active',selected);if(selected)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current')});
    closeMobile();
    document.title=labels[view]+' | COLORA Staff';
    window.scrollTo({top:0,behavior:'instant'});
  }
  function applyRoute(){const route=decodeURIComponent(location.hash.slice(1)||'home');const [view,...parts]=route.split('/');const detail=parts.join('/');navigate(view,detail);if(view==='library'&&typeof window.COLORA_LIBRARY_OPEN==='function')window.COLORA_LIBRARY_OPEN(detail||'');if(view==='operations'&&typeof window.COLORA_OPS_PLAYBOOK?.open==='function')window.COLORA_OPS_PLAYBOOK.open(detail||'');if(view==='email-templates'&&detail&&typeof window.COLORA_EMAIL_TEMPLATES?.select==='function')window.COLORA_EMAIL_TEMPLATES.select(detail);if(view==='brand-guide'&&['identity-logo','identity-pattern','identity-moodboard','identity-packaging'].includes(detail))requestAnimationFrame(()=>document.getElementById(detail)?.scrollIntoView({block:'start'}));if(view==='mail-setup'&&typeof window.COLORA_MAIL_GUIDE_SHOW==='function')window.COLORA_MAIL_GUIDE_SHOW(detail||'outlook');}
  // An explicit switch-account action clears only the Staff remember-me
  // credentials, so a remembered Staff session cannot trap Senior users.
  const switchAccount=$('switch-account');
  switchAccount?.addEventListener('click',()=>{
    try {
      localStorage.removeItem('staticrypt_passphrase');
      localStorage.removeItem('staticrypt_expiration');
    } catch (_) {}
    if(window.parent!==window){
      // Secure account-based portal owns the session in the parent document.
      // The encrypted legacy Staff login still uses the existing path.
      window.parent.postMessage({type:'colora-workspace-logout'},location.origin);
      return;
    }
    location.assign('/?staticrypt_logout=1');
  });
    document.querySelectorAll('[data-view]').forEach(btn=>btn.addEventListener('click',()=>{
    const route=btn.dataset.view+(btn.dataset.article?'/'+btn.dataset.article:'');
    if(location.hash==='#'+route) applyRoute(); else location.hash=route;
  }));
  // Native buttons avoid about:srcdoc hash-link navigation replacing the
  // decrypted Staff iframe with a fresh login document.
  document.querySelectorAll('[data-brand-target]').forEach(button=>{
    button.addEventListener('click',()=>{
      const target=button.dataset.brandTarget;
      if(!['identity-logo','identity-pattern','identity-moodboard','identity-packaging'].includes(target))return;
      location.hash='brand-guide/'+target;
      requestAnimationFrame(()=>document.getElementById(target)?.scrollIntoView({block:'start'}));
    });
  });
  // The global Quick Search owns the header search action and Cmd/Ctrl + K.
  // Do not redirect users to only the old Resource Library search.
  $('module-expand').addEventListener('click',()=>{
    const enabled=document.body.classList.toggle('module-immersive');
    $('module-expand').setAttribute('aria-pressed',String(enabled));
    $('module-expand').textContent=enabled?'Thu nhỏ ⤡':'Mở rộng ⤢';
  });
  menuButton.addEventListener('click',()=>{
    const opened=sidebar.classList.toggle('open');
    shade.hidden=!opened;document.body.classList.toggle('menu-open',opened);
    menuButton.setAttribute('aria-expanded',String(opened));
    if(opened)sidebar.scrollTop=0;
  });
  shade.addEventListener('click',closeMobile);
  window.addEventListener('hashchange',applyRoute);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeMobile();document.body.classList.remove('module-immersive');$('module-expand').textContent='Mở rộng ⤢';$('module-expand').setAttribute('aria-pressed','false')}});

  let signatureHTML = '';
  // Email clients handle table rows + inline pixel line-heights more consistently
  // than div margins (especially Gmail and desktop Outlook).
  function formatSignature(values) {
    const name=escapeHTML(values.get('name')).trim();
    const role=escapeHTML(values.get('role')).trim();
    const email=String(values.get('email')||'').trim();
    const phone=String(values.get('phone')||'').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw Error('Vui lòng nhập email công việc hợp lệ.');
    const emailHref='mailto:'+encodeURIComponent(email);
    const phoneHref='tel:'+encodeURIComponent(phone.replace(/[^+\d]/g,''));
    const rowStyle='font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:18px;mso-line-height-rule:exactly;padding:0;vertical-align:top;';
    const labelStyle=rowStyle+'width:22px;padding-right:12px;font-weight:700;color:#002451;';
    const valueStyle=rowStyle+'color:#53647a;';
    const roleRow=role?'<tr><td colspan="2" style="'+rowStyle+'padding:0 0 12px;color:#53647a;">'+role+' <span style="color:#9c8b78;">|</span> COLORA JEWELRY CO., LTD</td></tr>':'';
    const phoneRow=phone?'<tr><td style="'+labelStyle+'">T</td><td style="'+valueStyle+'"><a href="'+phoneHref+'" style="color:#53647a;text-decoration:none;">'+escapeHTML(phone)+'</a></td></tr>':'';
    return [
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;color:#002451;border-collapse:collapse;max-width:520px;">',
      '<tr><td style="padding:5px 0 18px 0;border:0;vertical-align:top;">',
      '<p style="margin:0 0 11px 0;padding:0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;mso-line-height-rule:exactly;color:#002451;"><strong style="font-weight:700;"><em style="font-style:italic;">Kính thư / Best regards,</em></strong></p>',
      '<p aria-hidden="true" style="margin:0 0 17px 0;padding:0;width:55px;height:0;font-size:0;line-height:0;border-top:1px solid #B08A5B;"></p>',
      '<img src="https://staff.colora.vn/apps/qr/assets/colora-lettermark.png" alt="COLORA" width="148" style="display:block;border:0;width:148px;height:auto;max-width:100%;">',
      '<div style="padding:1px 0 0 5px;margin:0;font-family:Arial,Helvetica,sans-serif;font-size:9px;font-weight:600;line-height:13px;mso-line-height-rule:exactly;letter-spacing:1.6px;white-space:nowrap;color:#B08A5B;">COLOR YOUR AURA</div>',
      '</td></tr><tr><td style="border-left:3px solid #B08A5B;padding:2px 0 5px 17px;vertical-align:top;">',
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;">',
      '<tr><td colspan="2" style="font-size:14px;font-weight:bold;line-height:20px;mso-line-height-rule:exactly;padding:0 0 5px;color:#002451;">'+name+'</td></tr>',
      roleRow,
      phoneRow,
      '<tr><td style="'+labelStyle+'">E</td><td style="'+valueStyle+'"><a href="'+emailHref+'" style="color:#53647a;text-decoration:none;overflow-wrap:anywhere;">'+escapeHTML(email)+'</a></td></tr>',
      '<tr><td style="'+labelStyle+'">W</td><td style="'+valueStyle+'"><a href="https://colora.vn/" style="color:#002451;text-decoration:none;">colora.vn</a></td></tr>',
      '</table></td></tr>',
      '<tr><td style="padding:20px 0 0 0;vertical-align:top;font-family:Arial,Helvetica,sans-serif;color:#53647a;">',
      '<p style="margin:0 0 12px 0;padding:0;font-family:Arial,Helvetica,sans-serif;font-size:10px;line-height:16px;mso-line-height-rule:exactly;color:#53647a;"><strong style="font-weight:700;">Please consider your environmental responsibilities before printing emails and documents.</strong></p>',
      '<p style="margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;font-size:10px;line-height:16px;mso-line-height-rule:exactly;color:#53647a;"><strong style="font-weight:700;">(!) Disclaimer:</strong> <em style="font-style:italic;">This email and any attachments may contain confidential or privileged information and are intended solely for the named recipient(s). If you have received this email in error, please notify the sender and delete it. You should not copy, distribute, disclose, or act on the contents of this email without authorization.</em></p>',
      '</td></tr></table>'
    ].join('');
  }
  function downloadText(text,filename,mime='text/html;charset=utf-8'){
    const url=URL.createObjectURL(new Blob([text],{type:mime}));
    const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  const signatureForm=$('signature-form');
  function renderSignature() {
    const values=new FormData(signatureForm);
    const email=String(values.get('email')||'');
    if(!values.get('name')&&!values.get('role')&&!email)return;
    try {signatureHTML=formatSignature(values);$('signature-preview').innerHTML=signatureHTML;$('signature-status').textContent='';}
    catch(err){$('signature-status').textContent=err.message;}
  }
  signatureForm.addEventListener('input',renderSignature);
  $('signature-download').addEventListener('click',()=>{
    if(!signatureForm.reportValidity())return;
    try{const html=formatSignature(new FormData(signatureForm));downloadText('<!doctype html><html><head><meta charset="utf-8"><title>COLORA Email Signature</title></head><body>'+html+'</body></html>','colora-email-signature.html');$('signature-status').textContent='Đã tải file chữ ký HTML.';}catch(err){$('signature-status').textContent=err.message;}
  });
  signatureForm.addEventListener('submit',async e=>{
    e.preventDefault();
    try {
      signatureHTML=formatSignature(new FormData(signatureForm));
      $('signature-preview').innerHTML=signatureHTML;
      if(navigator.clipboard && window.ClipboardItem && navigator.clipboard.write){
        await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([signatureHTML],{type:'text/html'}),'text/plain':new Blob([$('signature-preview').innerText],{type:'text/plain'})})]);
        $('signature-status').textContent='Đã sao chép chữ ký định dạng HTML. Bạn có thể dán vào phần chữ ký email.';
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText($('signature-preview').innerText);
        $('signature-status').textContent='Đã sao chép văn bản. Hãy chọn và sao chép phần xem trước nếu muốn giữ định dạng.';
      } else {
        $('signature-status').textContent='Hãy chọn nội dung trong khung xem trước và sao chép thủ công.';
      }
    } catch(err){$('signature-status').textContent='Không thể tự động sao chép. Chọn nội dung ở phần xem trước và sao chép thủ công.';}
  });


  // VietQR domestic account transfer: local QR, no customer records or network API.
  const paymentForm=$('payment-form');
  const paymentCanvas=$('payment-card');
  const paymentV2=Boolean($('payment-ref-type')&&$('payment-amount-mode')&&$('payment-total')&&$('payment-paid'));
  const paymentFormat=new Intl.NumberFormat('vi-VN');
  const paymentKinds={
    'MUA':'Thanh toán mua sẵn',
    'THANH TOAN':'Thanh toán toàn bộ',
    'COC':'Đặt cọc',
    'TAT TOAN':'Tất toán phần còn lại',
    'TTBS':'Thanh toán bổ sung',
    'PHI':'Phí dịch vụ / vận chuyển'
  };
  let paymentGeneration=0,paymentReady=null,paymentWasCalc=false;
  function paymentTLV(id,value){
    if(!/^[\x20-\x7E]+$/.test(value)||value.length>99)throw Error('Trường VietQR không hợp lệ.');
    return id+String(value.length).padStart(2,'0')+value;
  }
  function paymentCRC(value){
    let crc=0xffff;
    for(const byte of new TextEncoder().encode(value)){
      crc^=byte<<8;
      for(let bit=0;bit<8;bit++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4,'0');
  }
  function paymentReference(){
    const raw=$('payment-design').value.trim().toUpperCase();
    if($('payment-ref-type')?.value!=='order')return /^[A-Z][0-9]{2}$/.test(raw)?raw:'';
    if(!/^[A-Z0-9]{3,8}$/.test(raw))return '';
    // Haravan-style numerical order numbers get a DH prefix, so they can
    // never be confused with a design code in bank statements.
    const reference=/^\d+$/.test(raw)?'DH'+raw:raw;
    return reference.length<=8?reference:'';
  }
  function paymentDescription(){
    const kind=$('payment-kind').value, reference=paymentReference(), phone=$('payment-phone').value.trim();
    const order=$('payment-ref-type')?.value==='order';
    if(!Object.hasOwn(paymentKinds,kind)||!reference||(!phone&&!order)||(phone&&!/^\d{4}$/.test(phone)))return '';
    const suffix=phone?' '+phone:'';
    let result='COLORA '+kind+' '+reference+suffix;
    if(result.length>25){
      const shortened=kind==='TAT TOAN'?'TAT':kind==='THANH TOAN'?'TT':kind;
      result='COLORA '+shortened+' '+reference+suffix;
    }
    return result.length<=25?result:'';
  }
  function parsePaymentAmount(raw,allowZero=false){
    raw=raw.trim();
    if(!/^(?:\d+|\d{1,3}(?:[. ]\d{3})+)$/.test(raw))throw Error('Nhập số tiền VND nguyên, không dùng phần thập phân.');
    const amount=Number(raw.replace(/[. ]/g,''));
    if(!Number.isSafeInteger(amount)||amount<0||(!allowZero&&amount===0)||amount>999999999999)throw Error('Số tiền không hợp lệ (tối đa 12 chữ số).');
    return amount;
  }
  function calculatePaymentBalance(){
    const total=parsePaymentAmount($('payment-total').value);
    const paid=parsePaymentAmount($('payment-paid').value,true);
    if(paid>=total)throw Error('Số đã nhận phải nhỏ hơn tổng đơn; không tạo QR nếu không còn số tiền cần thu.');
    return total-paid;
  }
  function syncPaymentUI(){
    if(!paymentV2)return;
    const order=$('payment-ref-type').value==='order';
    const ref=$('payment-design');
    $('payment-ref-label').textContent=order?'Mã đơn hàng':'Mã thiết kế';
    ref.maxLength=order?8:3;
    ref.pattern=order?'[A-Za-z0-9]{3,8}':'[A-Za-z][0-9]{2}';
    ref.placeholder=order?'VD: 1001 hoặc DH1001':'R03';
    $('payment-phone').required=!order;
    $('payment-phone-label').textContent=order?'4 số cuối SĐT (nếu có)':'4 số cuối SĐT';
    $('payment-ref-hint').textContent=order?'Tối đa 8 ký tự, chỉ chữ và số. Mã thuần số tối đa 6 chữ số sẽ thêm DH. Dùng mã đơn duy nhất.':'Dùng mã đơn hàng nếu mua nhiều thiết kế hoặc cần phân biệt các lần mua của cùng khách.';
    const final=$('payment-kind').value==='TAT TOAN';
    const mode=$('payment-amount-mode');
    $('payment-mode-wrap').hidden=!final;mode.disabled=!final;
    if(!final)mode.value='manual';
    const calc=final&&mode.value==='balance';
    $('payment-calc').hidden=!calc;
    $('payment-total').disabled=$('payment-paid').disabled=!calc;
    $('payment-total').required=$('payment-paid').required=calc;
    $('payment-amount').readOnly=calc;
    if(calc){
      try{
        const balance=calculatePaymentBalance();
        $('payment-amount').value=paymentFormat.format(balance);
        $('payment-calc-status').textContent='Còn cần thu: '+paymentFormat.format(balance)+' VND';
      }catch(err){
        $('payment-amount').value='';
        $('payment-calc-status').textContent=($('payment-total').value&&$('payment-paid').value)?err.message:'Số còn lại = tổng đơn - đã nhận.';
      }
    }else if(paymentWasCalc){
      // Do not leave a calculated balance behind for another transaction type.
      $('payment-amount').value='';
      $('payment-total').value='';$('payment-paid').value='';
    }
    paymentWasCalc=calc;
  }
  function paymentValues(){
    if(!paymentV2)throw Error('Phiên bản giao diện cũ. Vui lòng tải lại Staff Workspace.');
    const amount=$('payment-amount-mode').value==='balance'&&$('payment-kind').value==='TAT TOAN'?calculatePaymentBalance():parsePaymentAmount($('payment-amount').value);
    const description=paymentDescription();
    if(!description)throw Error('Kiểm tra mã thiết kế hoặc mã đơn hàng; số điện thoại phải đủ 4 chữ số nếu nhập.');
    const account=$('payment-account-number').textContent.trim();
    if(!/^\d{9}$/.test(account))throw Error('Cấu hình tài khoản nhận không hợp lệ.');
    const kind=$('payment-kind').value;
    return {amount,description,account,kind,kindLabel:paymentKinds[kind],name:$('payment-account-name').textContent.trim()};
  }
  function paymentPayload(values){
    // NAPAS VietQR domestic transfer to account; Techcombank BIN 970407.
    const t=paymentTLV;
    const beneficiary=t('00','970407')+t('01',values.account);
    const merchant=t('00','A000000727')+t('01',beneficiary)+t('02','QRIBFTTA');
    const body=t('00','01')+t('01','12')+t('38',merchant)+t('53','704')+t('54',String(values.amount))+t('58','VN')+t('62',t('08',values.description))+'6304';
    return body+paymentCRC(body);
  }
  function invalidatePayment(){
    paymentGeneration++;paymentReady=null;
    syncPaymentUI();
    paymentCanvas.hidden=true;$('payment-empty').hidden=false;
    paymentCanvas.getContext('2d').clearRect(0,0,paymentCanvas.width,paymentCanvas.height);
    $('payment-download').disabled=true;$('payment-copy').disabled=true;
    $('payment-generate').disabled=false;
    $('payment-description').textContent=paymentDescription()||'Điền đủ thông tin để xem nội dung.';
    $('payment-status').textContent='';
  }
  function clearPayment(){
    paymentForm.reset();paymentWasCalc=false;invalidatePayment();
  }
  if(paymentForm&&paymentCanvas){
  paymentForm.addEventListener('input',invalidatePayment);
  paymentForm.addEventListener('change',event=>{
    if(event.target.id==='payment-ref-type')$('payment-design').value='';
    invalidatePayment();
  });
  paymentForm.addEventListener('reset',()=>queueMicrotask(()=>{paymentWasCalc=false;invalidatePayment()}));
  // Format on blur without altering the integer value typed by staff.
  for(const id of ['payment-amount','payment-total','payment-paid']){
    $(id)?.addEventListener('blur',event=>{
      if(!event.target.value||event.target.readOnly)return;
      try{event.target.value=paymentFormat.format(parsePaymentAmount(event.target.value,id==='payment-paid'));}
      catch(_){}
      // A blur is presentation-only: do not invalidate a correctly generated QR.
    });
  }
  function loadPaymentImage(blob){
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(blob),image=new Image();
      image.onload=()=>{URL.revokeObjectURL(url);resolve(image)};
      image.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Không thể đọc ảnh QR.'))};
      image.src=url;
    });
  }
  async function loadPaymentBrand(){
    // Use the official original navy lettermark from archived brand assets.
    // Canvas draws the PNG without the sidebar's CSS color filter.
    const logo=document.querySelector('.brand-logo');
    if(!logo)throw Error('Thiếu file logo COLORA. Vui lòng tải lại trang.');
    await logo.decode();
    if(!logo.naturalWidth||!logo.naturalHeight)throw Error('Không thể tải logo COLORA.');
    const fonts=await Promise.all([
      document.fonts.load('400 60px "COLORA Payment Serif"','Thanh toán mua sẵn 0123456789.'),
      document.fonts.load('400 17px "COLORA Payment Sans"','Kiểm tra người nhận'),
      document.fonts.load('600 42px "COLORA Payment Sans"','1.234.567 VND')
    ]);
    if(fonts.some(list=>list.length===0||list.some(face=>face.status!=='loaded')))throw Error('Không thể tải font chữ COLORA. Vui lòng tải lại trang.');
    return logo;
  }
  function paintPaymentCard(image,values,logo){
    // Official COLORA palette; a white quiet zone remains inside the QR tile.
    const palette={ivory:'#F4EDE1',navy:'#002451',gold:'#B08A5B',brown:'#4A2E23'};
    const ctx=paymentCanvas.getContext('2d');
    ctx.fillStyle=palette.ivory;ctx.fillRect(0,0,720,1000);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    const logoWidth=310,logoHeight=logoWidth*logo.naturalHeight/logo.naturalWidth;
    ctx.drawImage(logo,(720-logoWidth)/2,14,logoWidth,logoHeight);
    ctx.textAlign='center';ctx.textBaseline='middle';
    // Cormorant Garamond as the editorial/display voice; Open Sans for utility data.
    ctx.fillStyle=palette.navy;ctx.font='400 34px "COLORA Payment Serif"';ctx.fillText(values.kindLabel,360,119,656);
    ctx.font='400 60px "COLORA Payment Serif"';ctx.fillText(paymentFormat.format(values.amount),360,181,650);
    ctx.font='600 17px "COLORA Payment Sans"';ctx.fillText('VND',360,218);
    ctx.imageSmoothingEnabled=false;ctx.drawImage(image,108,238,504,504);
    ctx.fillStyle=palette.gold;ctx.fillRect(64,759,592,2);
    ctx.fillStyle=palette.navy;ctx.font='400 17px "COLORA Payment Sans"';ctx.fillText('TECHCOMBANK',360,785);
    ctx.font='600 31px "COLORA Payment Sans"';ctx.fillText(values.account,360,821);
    ctx.font='400 16px "COLORA Payment Sans"';ctx.fillText(values.name,360,855,640);
    ctx.font='600 21px "COLORA Payment Sans"';ctx.fillText(values.description,360,906,650);
    ctx.font='400 16px "COLORA Payment Sans"';ctx.fillStyle=palette.brown;ctx.fillText('Kiểm tra thông tin người nhận trước khi xác nhận.',360,956,650);
  }
  paymentForm.addEventListener('submit',async event=>{
    event.preventDefault();invalidatePayment();
    const generation=paymentGeneration;
    try{
      const values=paymentValues();
      if(typeof window.QRCodeStyling!=='function')throw Error('Thư viện QR chưa tải. Vui lòng tải lại trang.');
      $('payment-generate').disabled=true;$('payment-status').textContent='Đang tạo mã thanh toán…';
      const qr=new window.QRCodeStyling({width:504,height:504,type:'canvas',data:paymentPayload(values),margin:36,qrOptions:{errorCorrectionLevel:'M'},dotsOptions:{type:'square',color:'#002451'},cornersSquareOptions:{type:'square',color:'#002451'},cornersDotOptions:{type:'square',color:'#002451'},backgroundOptions:{color:'#FFFFFF'}});
      const blob=await qr.getRawData('png');
      if(!blob)throw Error('Không thể tạo mã QR.');
      const [image,logo]=await Promise.all([loadPaymentImage(blob),loadPaymentBrand()]);
      if(generation!==paymentGeneration)return;
      paintPaymentCard(image,values,logo);
      paymentReady=values;paymentCanvas.hidden=false;$('payment-empty').hidden=true;
      $('payment-download').disabled=false;$('payment-copy').disabled=false;
      $('payment-status').textContent='Đã tạo mã QR. Hãy đối chiếu trước khi gửi.';
    }catch(err){if(generation===paymentGeneration)$('payment-status').textContent=err.message||'Không thể tạo mã QR.';}
    finally{if(generation===paymentGeneration)$('payment-generate').disabled=false;}
  });
  $('payment-download').addEventListener('click',()=>{
    if(!paymentReady)return;
    const generation=paymentGeneration;
    paymentCanvas.toBlob(blob=>{
      if(generation!==paymentGeneration||!paymentReady)return;
      if(!blob){$('payment-status').textContent='Không thể tải ảnh PNG.';return;}
      const url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;link.download='COLORA-payment-qr-'+paymentReady.kind.replace(/ /g,'-').toLowerCase()+'.png';document.body.appendChild(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),2000);
    },'image/png');
  });
  $('payment-copy').addEventListener('click',async()=>{
    if(!paymentReady)return;
    const generation=paymentGeneration;
    try{await navigator.clipboard.writeText(paymentReady.description);if(generation===paymentGeneration)$('payment-status').textContent='Đã sao chép nội dung chuyển khoản.';}
    catch(_){if(generation===paymentGeneration)$('payment-status').textContent='Hãy chọn và sao chép nội dung chuyển khoản trong biểu mẫu.';}
  });
  syncPaymentUI();
  }

  applyRoute();
  // StatiCrypt replaces the whole document after a successful decrypt.
  // Keep the first-paint guard (inline in <head>) until stylesheet loading,
  // Staff app initialization, and a paint with brand fonts have completed.
  // Never reveal unformatted content when a required CSS asset fails.
  function finishStaffFirstPaint(){
    const fonts=document.fonts?.ready||Promise.resolve();
    const timeout=new Promise(resolve=>setTimeout(resolve,2800));
    Promise.race([fonts,timeout]).then(()=>{
      const sidebar=document.getElementById('sidebar');
      const themed=sidebar&&getComputedStyle(sidebar).backgroundColor==='rgb(0, 36, 81)';
      if(!themed){
        document.documentElement.dataset.coloraLoadError='true';
        return;
      }
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        // Clear the synchronous body guard only after CSS, fonts and route setup.
        document.body.style.removeProperty('visibility');
        document.body.dataset.staffReady='true';
        document.documentElement.dataset.coloraReady='true';
      }));
    }).catch(()=>{
      document.documentElement.dataset.coloraLoadError='true';
    });
  }
  if(document.readyState==='complete')finishStaffFirstPaint();
  else window.addEventListener('load',finishStaffFirstPaint,{once:true});
})();
