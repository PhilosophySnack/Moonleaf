import {createSolid} from './tissue-solid.js';
import {createAnatomicalDrive} from './anatomical-drive.js';
import {createPalmAnchors} from './palm-anchor.js';

export function createAdaptiveSolid(template,part){
  if(template.atlasNeighbors!==4||!template.atlasWeights)throw Error('Expected a graded tetrahedral template for '+part);
  return createSolid(template,part,{createDrive:mesh=>createAnatomicalDrive(mesh,template.roles),createPalms:createPalmAnchors});
}
