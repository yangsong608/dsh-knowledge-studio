import {test} from 'node:test'
import assert from 'node:assert/strict'
import {normalizeContract,requirementCriteria,acceptanceHash} from '../src/host/acceptance.ts'
const row={id:'search',requirement:'搜索知识',acceptance:'输入不存在的词后显示空态',status:'confirmed'}
const contract={version:1,approved:true,preconditions:'已有两条样例',cases:[{id:'empty',name:'空态',given:[{kind:'count',target:{by:'role',role:'listitem',name:''},expected:2}],steps:[{action:'fill',target:{by:'label',name:'关键词'},value:'不存在'}],assertions:[{kind:'count',target:{by:'role',role:'listitem',name:''},expected:0},{kind:'visible',target:{by:'text',name:'暂无结果'}}]}]}
test('confirmed contract binds immutable requirement text; missing, unapproved and stale contracts remain unknown',()=>{
 const normalized=normalizeContract(contract,row)!
 assert.equal(normalized.requirementHash,acceptanceHash(row))
 assert.equal(requirementCriteria([{...row,acceptanceContract:normalized}])[0].kind,'acceptance_case')
 for(const r of [row,{...row,acceptanceContract:{...normalized,approved:false}},{...row,acceptance:'改为始终展示全部数据',acceptanceContract:normalized}])assert.equal(requirementCriteria([r])[0].kind,'acceptance_unavailable')
})
test('contract parser refuses scripts, unsupported actions, unsafe IDs, duplicate cases and absent assertions',()=>{
 for(const raw of [{...contract,cases:[{...contract.cases[0],id:'../outside'}]},{...contract,cases:[contract.cases[0],contract.cases[0]]},{...contract,cases:[{...contract.cases[0],steps:[{action:'evaluate',target:{by:'text',name:'x'},value:'fetch()'}]}]},{...contract,cases:[{...contract.cases[0],assertions:[]}]},{...contract,cases:[{...contract.cases[0],assertions:[{kind:'count',target:{by:'role',role:'listitem',name:''},expected:-1}]}]}])assert.throws(()=>normalizeContract(raw,row),{code:'INVALID_ACCEPTANCE_CONTRACT'})
})
