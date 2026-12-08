import {mountTnkRewardHome} from './tnk-reward-home.mjs';
const heroSelectors={hospital:'#hzip-welcome,.hzip-hero,#dr-room-home',vet:'#vr-home,.vr-hero',enterprise:'.dr-enterprise-hero,.enterprise-work-hero,.enterprise-console-hero,.enterprise-hero',guardian:'[data-guardian-home-hero]'};
// dto must come from a request already authenticated by the existing own-room
// route with the same actor/session. Do not call this with a client form or fixture.
export function renderTnkHomeBridge(root,{role,page,signedIn,dto,approvedTestEntry}={}){
 const after = root?.querySelector(heroSelectors[role]??'[data-no-reward-anchor]');
 const serverStatus=dto?.ownScopeVerified===true&&dto.role===role?dto:undefined;
 return mountTnkRewardHome(root,{mode:'dev-review',role,page,signedIn,serverStatus,
   devEntry:approvedTestEntry,after});
}
