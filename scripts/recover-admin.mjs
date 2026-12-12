import {accountAction,usersList} from '../admin-operations.mjs';
import {publicOrigin} from '../http-utils.mjs';
import {db} from '../cms-db.mjs';
try{const email=process.argv[2],owner=usersList().find(u=>u.role==='owner');if(!owner||!email)throw Error('Usage: npm run admin:recover -- account@example.org. An owner account must exist.');const result=accountAction({action:'recover',email},owner);console.log('One-use recovery link; expires in one hour. Keep this link private.\n'+(publicOrigin||'http://127.0.0.1:4173')+'/admin/access/#token='+result.token);}finally{db.close();}
