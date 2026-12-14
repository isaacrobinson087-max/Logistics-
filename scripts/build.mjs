import {cp,copyFile,rm,stat} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});
await cp('experience','dist',{recursive:true});
for(const file of ['_headers','robots.txt'])await copyFile(file,'dist/'+file);
await stat('dist/index.html');
