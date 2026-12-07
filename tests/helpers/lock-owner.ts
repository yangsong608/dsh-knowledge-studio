import { CardStore } from '../../src/host/store.ts'
const store = new CardStore(process.argv[2]!)
store.coordinate('killed-lock', () => { process.send?.('locked'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0) })
