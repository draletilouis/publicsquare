const gallery=document.querySelector('.sq-gallery');
if(gallery){
  const photographs=JSON.parse(gallery.dataset.photos);
  const photo=gallery.querySelector('img');
  let i=0;
  gallery.querySelector('div').hidden=photographs.length<2;
  gallery.querySelectorAll('button').forEach((button,n)=>button.addEventListener('click',()=>{
    i=(i+(n?1:-1)+photographs.length)%photographs.length;
    const {image,caption,alt}=photographs[i];
    photo.src=image;
    photo.alt=alt;
    gallery.querySelector('span').textContent=caption;
  }));
}
