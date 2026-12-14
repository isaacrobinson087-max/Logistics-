(()=>{
 const box=document.getElementById('provider');
 if(!box)return;
 const feedback=document.getElementById('feedback');
 function init(){
  try{
   const id=window.google.accounts.id;
   id.initialize({client_id:box.dataset.client,nonce:box.dataset.nonce,auto_select:false,ux_mode:'popup',callback:result=>{
     if(!result.credential){feedback.textContent='No Google account selected. Try the full-page option.';return}
     feedback.textContent='Verifying your Google account…';
     const form=document.createElement('form');
     form.method='post';form.action='/api/customer/identity';
     const input=document.createElement('input');input.type='hidden';input.name='credential';input.value=result.credential;
     const tx=document.createElement('input');tx.type='hidden';tx.name='transaction';tx.value=box.dataset.nonce;
     form.append(input,tx);document.body.append(form);form.submit()
   }});
   id.renderButton(box,{theme:'outline',size:'large',shape:'pill',text:'continue_with',width:Math.min(335,box.clientWidth)});
  }catch{feedback.textContent='Use the full-page Google option below.'}
 }
 const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.onload=init;
 script.onerror=()=>feedback.textContent='Google popup unavailable. Try the full-page option.';
 document.head.append(script)
})();
