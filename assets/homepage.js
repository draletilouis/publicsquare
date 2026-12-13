const gallery=document.querySelector('.sq-gallery');
if(gallery){
  const photographs=[
    ['students','Track the Air, Kampala','Participants in the Track the Air run in Kampala'],
    ['market','Market day, Uganda','A busy market in Uganda'],
    ['campus','Student fieldwork','Students taking part in a clean air activity'],
    ['circle','Community dialogue','An outdoor community discussion']
  ];
  const photo=gallery.querySelector('img');
  let i=photographs.findIndex(([file])=>photo.src.endsWith(file+'.webp'));
  gallery.querySelector('div').hidden=false;
  gallery.querySelectorAll('button').forEach((button,n)=>button.addEventListener('click',()=>{
    i=(i+(n?1:-1)+photographs.length)%photographs.length;
    const [file,caption,alt]=photographs[i];
    photo.src='/assets/images/'+file+'.webp';
    photo.alt=alt;
    gallery.querySelector('span').textContent=caption;
  }));
}
