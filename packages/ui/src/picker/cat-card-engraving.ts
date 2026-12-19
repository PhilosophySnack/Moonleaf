// Coordinates follow the graphite master. Its silver rim occupies about 880 × 1408 pixels.
export const crown='M140 453 C140 335 131 243 198 164 C265 103 387 76 526 77 C665 75 789 109 854 164 C915 236 912 349 911 453'
export const upper=[
  'M145 565 C145 340 324 136 526 136 C724 136 905 337 905 553',
  'M146 528 C165 344 323 193 526 193 C731 193 887 349 904 528'
]
export const lower=[
  'M145 550 V948 C145 1015 166 1071 203 1124 C257 1223 379 1288 527 1318 C631 1346 747 1354 822 1358',
  'M905 549 V941 C905 1032 861 1105 813 1157 C751 1230 644 1296 558 1325 C458 1361 306 1384 184 1390'
]
export const outerTails='M139 988 C123 1125 175 1280 328 1375 M911 987 C926 1130 865 1288 717 1376'
export const stars=[[199,164,52,57],[527,193,59,87],[854,164,52,57],[145,709,21,25],[905,709,21,25],[186,1333,27,31],[868,1333,27,31]]
export const beads=[[203,1124,6.2],[813,1157,5.8],[527,1318,5.2]]
export const crescent='M574 536 C520 515 444 536 397 586 C337 650 342 741 393 805 C440 864 538 880 605 836 Q629 821 645 799 C604 838 551 844 504 830 C439 811 403 760 407 686 C408 611 471 524 574 536Z'
export const tail='M606 674 C635 658 666 683 677 710 C703 778 660 834 599 849 C652 827 680 772 665 721 C655 689 632 668 606 674Z'
// Three fine curved fiber plates share a tile. A seeded sequence keeps them stable under moving light.
let seed=7811
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
export const fibers=Array.from({length:3},()=>Array.from({length:420},()=>{
  const x=(random()*116).toFixed(1),y=(random()*116).toFixed(1)
  const dx=(random()*3.6+.5).toFixed(1),dy=((random()-.68)*5).toFixed(1)
  return 'M'+x+' '+y+'q1.2 -1.3 '+dx+' '+dy
}).join(' '))
