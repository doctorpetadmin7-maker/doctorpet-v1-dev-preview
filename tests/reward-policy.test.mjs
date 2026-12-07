import assert from 'node:assert/strict';
import {DEFAULTS,LIVE_SETTLEMENT_ENABLED,estimate} from '../shared/reward-policy.mjs';
assert.equal(LIVE_SETTLEMENT_ENABLED,false);
for(const [participation,expected] of [[0,0],[10,10500],[20,21000],[30,31500],[50,52500],[100,105000]])assert.equal(estimate({...DEFAULTS,participation}).platform,expected);
for(const [hospitals,expected] of [[100,2100000],[500,10500000],[1000,21000000],[5000,105000000]])assert.equal(estimate({...DEFAULTS,hospitals}).platform,expected);
for(const platformShare of [0,1,50,99,100]){const r=estimate({...DEFAULTS,platformShare});assert.equal(r.platform+r.guardian,r.gross);}
for(const [key,value] of [['hospitals',0],['guardians',-1],['participation',101],['views',1.5],['settlement',-1],['platformShare',NaN],['days',32]])assert.throws(()=>estimate({...DEFAULTS,[key]:value}),RangeError);
const r=estimate(DEFAULTS);assert.equal(r.gross,42000);assert.equal(r.guardian,21000);assert.equal(r.monthlyCompletions,1200);assert.equal(r.annual,252000);
console.log('Reward simulation tests passed');
