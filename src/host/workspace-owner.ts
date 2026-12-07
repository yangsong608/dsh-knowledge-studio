import {DatabaseSync} from 'node:sqlite'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {Layout,type LayoutOptions} from './layout.ts'
import {within} from './paths.ts'
import {fail} from '../shared/errors.ts'

/** Acquire before any task recovery. SQLite serializes acquisition and stale-owner replacement. */
export function ownWorkspace(root:string,options:LayoutOptions={}):()=>void {
 const layout=new Layout(root,options),releases:(()=>void)[]=[]
 try{
  for(const directory of [...new Set([layout.dataRoot,layout.kbRoot,layout.projectRoot])].sort()){
   mkdirSync(directory,{recursive:true,mode:0o700})
   const db=new DatabaseSync(within(directory,join(directory,'.studio-runtime.db'))),token=randomUUID()
   try{
    db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS runtime_owner(singleton INTEGER PRIMARY KEY CHECK(singleton=1),pid INTEGER NOT NULL,token TEXT NOT NULL); BEGIN IMMEDIATE;')
    const owner=db.prepare('SELECT pid FROM runtime_owner WHERE singleton=1').get()
    if(owner){
     const pid=Number(owner.pid)
     if(!Number.isSafeInteger(pid)||pid<1)fail('WORKSPACE_BUSY')
     try{process.kill(pid,0);fail('WORKSPACE_BUSY',{message:'此工作区正在另一个运行实例中打开，请先关闭该实例。'})}
     catch(e){if((e as NodeJS.ErrnoException).code!=='ESRCH')throw e}
    }
    db.prepare('INSERT OR REPLACE INTO runtime_owner VALUES(1,?,?)').run(process.pid,token)
    db.exec('COMMIT')
   }catch(e){try{db.exec('ROLLBACK')}catch{}db.close();throw e}
   let released=false
   releases.push(()=>{if(released)return;released=true;try{db.prepare('DELETE FROM runtime_owner WHERE singleton=1 AND token=?').run(token)}finally{db.close()}})
  }
 }catch(e){for(const release of releases.reverse())release();throw e}
 let released=false
 return()=>{if(released)return;released=true;for(const release of releases.reverse())release()}
}
