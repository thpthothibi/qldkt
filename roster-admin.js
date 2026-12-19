(()=>{
'use strict';
if(typeof importBox!=='function'||window.htbRosterInstalled)return;
window.htbRosterInstalled=true;
const original=importBox;
importBox=function(kind){
 if(kind!=='roster'||!isAdmin())return original(kind);
 return `<section class="dropzone"><h3>Danh sách phòng thi</h3>
 <p>${esc(S.year)} · ${esc(S.period)} · Nhập Excel chỉ thêm dòng mới.</p>
 <div style="display:flex;gap:9px;justify-content:center;flex-wrap:wrap">
 <button style="background:#08764f;color:white" data-action="chooseImport" data-kind="roster">Nhập danh sách Excel</button>
 <button style="background:#a94c04;color:white" data-roster="replace">Thay thế danh sách theo khối</button>
 <button style="background:#b42332;color:white" data-roster="delete">Xóa danh sách theo khối</button>
 <button data-action="template" data-kind="roster">Tải file mẫu</button></div>
 <p>🔒 Khối đã có phiếu điểm sẽ bị khóa xóa và thay thế.</p></section><div id="importPreview"></div>`;
};
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-roster]');
 if(!button||S.busy||!isAdmin()||S.page!=='rooms')return;
 const mode=button.dataset.roster,replace=mode==='replace',verb=replace?'THAY':'XÓA';
 const year=S.year,period=S.period,token=S.token;
 if(!year||!period)return toast('Chọn năm học và đợt kiểm tra trước.',true);
 modal(`<h2>${replace?'Thay thế':'Xóa'} danh sách theo khối · Q45</h2>
 <p>${esc(year)} · ${esc(period)}</p>
 <p>Áp dụng cho <b>tất cả môn và phòng</b> của khối, kể cả khi đang lọc một môn.</p>
 <label class="field">Khối<select id="raGrade">${options(['10','11','12'],'','Chọn khối')}</select></label>
 <p id="raInfo" role="status"></p><div id="raPanel" hidden>
 <button id="raBackup">Tải bản sao Excel toàn khối</button>
 ${replace?'<p>Danh sách MỚI · Chọn một file đủ mọi môn, một trang tính theo mẫu.</p><input id="raFile" type="file" accept=".xlsx,.xls,.csv" style="max-width:100%">':''}
 <label id="raRecovery" hidden><input id="raRestart" type="checkbox"> Bắt đầu lại với bản sao hoặc tệp thay thế khác. Dữ liệu dở dang sẽ bị xóa.</label>
 <p id="raCompare" style="white-space:pre-line;max-height:24vh;overflow:auto"></p>
 <label id="raOmit" hidden><input type="checkbox" id="raAccept"> Tôi đồng ý bỏ các môn không có trong tệp mới.</label>
 <div id="raAudit" hidden><p id="raHint">Chọn bản sao Excel đầy đủ đã tải trước khi xóa để đối chiếu. Tệp được đọc trên máy của bạn.</p><input id="raOriginal" type="file" accept=".xlsx" style="max-width:100%"><p id="raMatch" role="status"></p><label class="field">Gõ <b id="raCount"></b><input id="raVerify" autocomplete="off"></label></div>
 <label class="field">Gõ <b id="raWord"></b> để xác nhận<input id="raText" autocomplete="off"></label></div>
 <p id="raError" class="error" role="alert"></p>
 <div class="modal-actions"><button data-action="close" id="raClose">Hủy</button>
 <button id="raGo" style="background:${replace?'#a94c04':'#b42332'};color:white" disabled>Xác nhận ${replace?'thay thế':'xóa'}</button></div>`);
 const [grade,info,panel,backup,file,compare,word,input,error,go,close]=
 ['Grade','Info','Panel','Backup','File','Compare','Word','Text','Error','Go','Close'].map(id=>$('#ra'+id));
 let seq=0,snap=null,lines=[],saved=false;
 const audit=$('#raAudit'),originalFile=$('#raOriginal'),match=$('#raMatch'),count=$('#raCount'),verify=$('#raVerify');
 let matched=false;
 verify.oninput=()=>check();
 originalFile.onchange=async()=>{
   const ref=snap,f=originalFile.files[0];matched=false;verify.value=input.value=match.textContent='';check();
   if(!ref||!f)return;
   try{
     await loadExcel();const b=XLSX.read(await f.arrayBuffer(),{type:'array',cellText:true});
     if(ref!==snap||originalFile.files[0]!==f)return;
     const grid=XLSX.utils.sheet_to_json(b.Sheets[b.SheetNames[0]],{header:1,raw:false,defval:'',blankrows:false});
     if(b.SheetNames.length!==1||JSON.stringify(grid.shift())!==JSON.stringify(headers)||grid.length!==(ref.expanded?ref.rows.length:ref.job.before)||grid.some(a=>String(a[0])!==grade.value))throw Error('Sai mẫu, khối hoặc số dòng. Kiểm tra tệp cần đối chiếu.');
     const keys=new Set(grid.map(a=>JSON.stringify(a.map(String))));
     if(keys.size!==grid.length)throw Error('Bản sao có dòng trùng.');
     if(ref.rows.some(a=>!keys.delete(JSON.stringify(a.map(v=>String(v).replace(/^[=+@-]/,x=>"'"+x))))))throw Error('Có dòng khác bản sao. Đã khóa thao tác.');
     matched=true;match.textContent='Đã đối chiếu đủ '+ref.rows.length+' dòng còn lại với bản sao.';check();
   }catch(e){if(ref===snap)match.textContent=e.message;}
 };
 const omit=$('#raOmit'),accept=$('#raAccept');omit.hidden=true;accept.onchange=()=>{input.value='';check();};
 const restart=$('#raRestart'),recovery=$('#raRecovery');
 restart.onchange=()=>{input.value='';check();};
 async function hashes(rows){
   const a=[''];let tail='';
   for(let i=Math.ceil(rows.length/45)-1;i>=0;i--){
     const data=new TextEncoder().encode(JSON.stringify([rows.slice(i*45,(i+1)*45),tail]));
     tail=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('').slice(0,32);
     a.unshift(tail);
   }
   return a;
 }
 const headers=importDefs.roster.headers;
 const current=()=>grade.isConnected&&$('#modal').open&&isAdmin()&&S.token===token&&S.year===year&&S.period===period&&S.page==='rooms';
 const scope=()=>({year,period,grade:grade.value});
 function check(){go.disabled=S.busy||(!audit.hidden&&(!matched||verify.value!==count.textContent))||(!omit.hidden&&!accept.checked)||!current()||!saved||!snap||snap.locked!==false||(!snap.job&&!snap.rows.length)||(replace&&!lines.length)||input.value!==word.textContent;}
 input.oninput=check;
 grade.onchange=async()=>{
   const id=++seq;snap=null;saved=false;lines=[];panel.hidden=true;
   audit.hidden=true;matched=false;verify.value=originalFile.value=match.textContent='';omit.hidden=true;accept.checked=false;restart.checked=false;recovery.hidden=true;backup.hidden=false;if(file)file.value='';input.value=compare.textContent=error.textContent=info.textContent='';check();
   if(!grade.value)return;
   info.textContent='Đang kiểm tra danh sách và điểm toàn khối…';
   try{
     const r=await api('rosterPreview',scope());
     if(r.q!==44)throw Error('Cần cập nhật Worker Q44 trước.');
     while(id===seq&&current()&&!r.locked&&r.more){
       info.textContent='Đang đếm trực tiếp · Đã đọc '+r.rows.length+' dòng…';
       const more=await api('rosterPreview',{...scope(),start:r.rows.length,version:r.version});
       if(more.locked||more.version!==r.version||more.q!==44)throw Error('Danh sách vừa thay đổi. Chọn lại khối.');
       r.rows.push(...more.rows);r.ids.push(...more.ids);r.more=more.more;
     }
     if(!r.locked&&(r.rows.length!==r.ids.length||new Set(r.ids).size!==r.rows.length))throw Error('Có dòng trùng khi đọc. Vui lòng chọn lại khối.');
     if(id!==seq||!current())return;
     if(!r?.version||typeof r.locked!=='boolean'||!Array.isArray(r.rows)||r.rows.some(a=>!Array.isArray(a)||a.length!==7||a[0]!==grade.value))throw Error('Phản hồi không hợp lệ.');
     if(r.locked){info.textContent='🔒 Khối '+grade.value+' đã có phiếu điểm, kể cả phiếu nháp. Không thể xóa hoặc thay thế.';return;}
     if(r.job){
       const j=r.job;
       if(j.mode==='replace'&&!replace){info.textContent='Đang thay danh sách. Hãy chọn Thay thế danh sách theo khối để tiếp tục.';return;}
       const n=r.rows.length,expected=j.pos||j.left;
       r.expanded=j.mode==='delete'&&!j.pos&&j.before===5000&&n>5000;
       if((j.pos&&n!==j.pos)||(!j.pos&&n>j.before&&!r.expanded)){info.textContent='Đã khóa. Thực tế '+n+' dòng, dự kiến '+expected+'. Giữ bản sao và kiểm tra dữ liệu.';return;}
       if(r.expanded&&!replace&&r.revision!==45){info.textContent='Muốn xóa riêng, cần Worker Q45. Để thay trực tiếp, chọn Thay thế danh sách theo khối với Worker Q44 hiện tại.';return;}
       snap=r;saved=!n;backup.hidden=!n;panel.hidden=false;
       backup.textContent='Tải bản sao '+n+' dòng còn lại';
       if(n!==expected){audit.hidden=false;count.textContent='CÒN '+n;}
       word.textContent=verb+' '+grade.value;recovery.hidden=!replace||j.mode==='delete';
       if(j.mode==='delete'&&replace)restart.checked=true;
       $('#raHint').textContent='Chọn bản sao Excel đầy đủ đã tải trước khi xóa để đối chiếu.';
       if(r.expanded){
         const counts=new Map();
         for(const line of r.rows)counts.set(line[1],(counts.get(line[1])||0)+1);
         info.textContent='Tác vụ cũ dự kiến '+expected+' dòng. Đếm lại được '+n+' dòng của khối '+grade.value+'. Kiểm tra tất cả các môn trước khi xác nhận. '+(replace?'Bạn sắp thay toàn bộ phần còn lại bằng tệp mới.':'Bạn sắp xóa toàn bộ phần còn lại.');
         compare.textContent=Array.from(counts,([k,v])=>k+'   '+v).join('\n');
         $('#raHint').textContent='Đối chiếu bằng tệp CON_LAI_K'+grade.value+'_…xlsx vừa tải ('+n+' dòng). Giữ riêng bản sao cũ. '+(replace?'Ô phía trên dành cho danh sách MỚI. Ô dưới đây dành cho bản sao phần còn lại.':'');
         backup.textContent='1. Tải bản sao '+n+' dòng còn lại';
       }else info.textContent='Ban đầu '+j.before+' dòng · Dự kiến '+expected+' · Thực tế '+n+'. '+(n?'Tải bản sao phần còn lại. ':'')+(n!==expected?'Cần đối chiếu bản sao gốc. ':'')+(replace?(j.mode==='delete'?'Chọn bản sao để khôi phục.':'Chọn lại đúng tệp Excel để tiếp tục, hoặc dùng bản sao để khôi phục.'):(n?'Chỉ xóa phần còn lại sau khi xác nhận.':'Xác nhận để hoàn tất và mở khóa. Không còn dòng nào cần xóa.'));
       return;
     }
     if(!r.rows.length){info.textContent='Khối chưa có danh sách. Dùng Nhập danh sách Excel.';return;}
     snap=r;panel.hidden=false;word.textContent=verb+' '+grade.value;
     info.textContent='Khối '+grade.value+' có '+r.rows.length+' dòng. Tải bản sao trước khi xác nhận.';
     backup.textContent='Tải bản sao Excel toàn khối';
   }catch(e){if(id===seq)info.textContent='🔒 Không kiểm tra được dữ liệu máy chủ. '+e.message;}
 };
 backup.onclick=async()=>{
   const ref=snap;
   try{await xlsxDownload(headers,ref.rows,(ref.job?'CON_LAI_K':'DS_K')+grade.value+'_'+Date.now()+'.xlsx','Danh sách',()=>current()&&ref===snap);
     if(current()&&ref===snap){saved=true;backup.textContent='Đã yêu cầu tải bản sao · Tải lại';check();}
   }catch(e){error.textContent=e.message;}
 };
 if(file)file.onchange=async()=>{
   const id=++seq,f=file.files[0];lines=[];input.value=error.textContent=compare.textContent='';check();
   omit.hidden=true;accept.checked=false;if(!f)return;
   try{
     if(snap.expanded&&/^(CON_LAI_K|DS_K)/i.test(f.name))throw Error('Hãy chọn danh sách MỚI ở ô này. Bản sao dùng ở ô đối chiếu phía dưới.');if(f.size>5242880)throw Error('File vượt 5 MB.');
     await loadExcel();const book=XLSX.read(await f.arrayBuffer(),{type:'array',cellText:true});
     if(!current()||id!==seq)return;
     if(book.SheetNames.length!==1)throw Error('Gộp tất cả môn vào một trang tính trước khi thay.');
     const grid=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,defval:'',raw:false,blankrows:false});
     const cols=(grid.shift()||[]).map(s=>String(s).trim());
     if(headers.some(h=>cols.filter(c=>c===h).length!==1))throw Error('Tiêu đề không đúng mẫu.');
     const rows=grid.map(a=>Object.fromEntries(headers.map(h=>[h,String(a[cols.indexOf(h)]??'').trim()])));
     if(rows.some(r=>r['Khối']!==grade.value))throw Error('File chứa dòng khác khối đã chọn.');
     for(const r of rows)r.STT=String(Number(r.STT));
     const {errors}=validateImport('roster',rows);if(errors.length)throw Error(errors.slice(0,3).join(' '));
     const next=rows.map(r=>headers.map(h=>r[h]));
     const counts=a=>{const m=new Map();for(const row of a)m.set(row[1],(m.get(row[1])||0)+1);return m;};
     const old=counts(snap.rows),fresh=counts(next);
     compare.textContent=['Số dòng cũ → mới   '+snap.rows.length+' → '+next.length,...[...new Set([...old.keys(),...fresh.keys()])].map(k=>k+'   '+(old.get(k)||0)+' → '+(fresh.get(k)||0)+(fresh.has(k)?'':' ⚠ Sẽ bỏ môn này'))].join('\n');
     omit.hidden=(!!snap.job&&!snap.expanded)||![...old.keys()].some(k=>!fresh.has(k));
     if(snap.job&&!snap.expanded)compare.textContent='Tệp đã chọn gồm '+next.length+' dòng.';
     lines=next;check();
   }catch(e){if(id===seq)error.textContent=e.message;}
 };
 go.onclick=async()=>{
   check();if(go.disabled)return;
   const payload={...scope(),q:44,version:snap.version,mode,rows:lines,confirm:input.value};
   cancelReportSearch();S.busy=true;for(const el of [grade,file,backup,input,close,go,restart,accept,originalFile,verify])if(el)el.disabled=true;
   info.textContent='Máy chủ đang kiểm tra lại và lưu…';
   let ok=false;
   try{
     const chain=await hashes(lines);
     if(!current())throw Error('Phiên làm việc đã thay đổi.');
     let result=snap;
     if(snap.expanded&&!window.confirm('Xác nhận '+(replace?'thay thế':'xóa')+' toàn bộ '+snap.rows.length+' dòng còn lại của khối '+grade.value+' · '+year+' · '+period+'?'+(replace?' Danh sách mới gồm '+lines.length+' dòng.':'')))throw Error('Đã hủy trước khi ghi.');
     if(!audit.hidden&&!restart.checked){
       result=await api('rosterStep',{...payload,rows:[],reconcile:true,reviewed:matched,oldLeft:snap.job.left,confirmScope:[grade.value,year,period,snap.rows.length].join("|"),observed:snap.rows.length,confirmRemaining:verify.value});
     }
     if(!snap.job||restart.checked){
       result=await api('rosterBegin',{...payload,before:snap.rows.length,restart:restart.checked});
     }else if(snap.job.root!==chain[0])throw Error('Tệp khác tệp ban đầu. Chọn đúng tệp hoặc đánh dấu bắt đầu lại.');
     let steps=0;
     while(result.job){
       if(!current()||++steps>800)throw Error('Vui lòng mở lại danh sách để tiếp tục.');
       const j=result.job;
       info.textContent=j.left?'Đang xóa danh sách cũ · Còn '+j.left+' dòng':j.pos<j.count?'Đang ghi '+j.pos+' / '+j.count+' dòng…':'Đang kiểm tra kết quả…';
       const part=j.left?[]:lines.slice(j.pos,j.pos+45);
       const start=snap.rows.length-j.left;
       const batch=j.left?snap.rows.slice(start,start+90).map((a,i)=>[snap.ids[start+i],...a]):[];
       result=await api('rosterStep',{...payload,batch,version:result.version,rows:part,next:chain[1+Math.floor(j.pos/45)]||''});
     }
     if(result?.committed!==true||result.count!==lines.length)throw Error('Thiếu xác nhận từ máy chủ.');
     ok=true;
   }catch(e){info.textContent='Chưa xác nhận được kết quả. Đóng, mở lại cùng thao tác và chọn lại khối để kiểm tra hoặc tiếp tục.';error.textContent=e.message;panel.hidden=true;snap=null;}
   finally{S.busy=false;close.disabled=false;}
   if(ok&&current()){
     closeModal();cancelReportSearch();indexCache.clear();reportCache.clear();roomChoiceSerial++;
     roomChoiceState={key:'',rooms:[],busy:false,error:'',time:0};roomSearchReady=false;
     S.importRows=[];S.data={roster:[],records:[],mappings:[]};S.filters={grade:payload.grade,subject:'',room:'',className:''};
     renderContent();toast('Đã '+(replace?'thay danh sách':'xóa danh sách')+' khối '+payload.grade+'. Còn '+lines.length+' dòng.');
   }
 };
});
})();
