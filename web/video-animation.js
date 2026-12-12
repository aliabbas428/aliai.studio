const fileInput=document.getElementById("imageFile");
const preview=document.getElementById("preview");
const uploadTitle=document.getElementById("uploadTitle");
const uploadHint=document.getElementById("uploadHint");
const promptInput=document.getElementById("prompt");
const count=document.getElementById("count");
const generate=document.getElementById("generate");
const statusText=document.getElementById("status");
let selectedFile=null;
fileInput.addEventListener("change",()=>{
 const f=fileInput.files?.[0]; if(!f)return;
 if(!["image/png","image/jpeg","image/webp"].includes(f.type)){statusText.textContent="Please choose a PNG, JPG or WEBP image.";fileInput.value="";return;}
 if(f.size>10*1024*1024){statusText.textContent="Image is larger than 10 MB. Please choose a smaller image.";fileInput.value="";return;}
 selectedFile=f; preview.src=URL.createObjectURL(f);preview.hidden=false;
 uploadTitle.textContent=f.name;uploadHint.textContent=(f.size/1024/1024).toFixed(2)+" MB";
});
promptInput.addEventListener("input",()=>count.textContent=promptInput.value.length+" / 1200");
generate.addEventListener("click",async()=>{
 if(!selectedFile){statusText.textContent="Please upload an image first.";return;}
 if(!promptInput.value.trim()){statusText.textContent="Please describe how the image should move.";return;}
 generate.disabled=true;statusText.textContent="Checking video generation service…";
 try{
  const response=await fetch("/api/video/status");
  const data=await response.json();
  if(!response.ok||!data.ready)throw new Error(data.message||"Wan 2.1 service is not connected yet.");
  const form=new FormData();form.append("image",selectedFile);form.append("prompt",promptInput.value.trim());form.append("ratio",document.getElementById("ratio").value);form.append("duration",document.getElementById("duration").value);
  statusText.textContent="Sending job to video service…";
  const result=await fetch("/api/video/animate",{method:"POST",body:form});
  const out=await result.json();if(!result.ok)throw new Error(out.error||"Video generation failed.");
  if(out.videoUrl){const box=document.getElementById("result");box.innerHTML="";const video=document.createElement("video");video.controls=true;video.src=out.videoUrl;box.appendChild(video);const link=document.getElementById("download");link.href=out.videoUrl;link.hidden=false;statusText.textContent="Video generated successfully.";}
  else statusText.textContent="Job submitted. "+(out.message||"Check the connected video service for progress.");
 }catch(e){statusText.textContent=e.message;}
 finally{generate.disabled=false;}
});