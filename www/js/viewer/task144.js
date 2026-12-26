export function snapValue(value,step=1){if(!Number.isFinite(value)||!Number.isFinite(step)||step<=0||step>10000)throw new TypeError("invalid snap values");return Math.round(value/step)*step;}
export function snapVector(vector,step=1){if(!Array.isArray(vector)||vector.length!==3)throw new TypeError("3D vector required");return vector.map(v=>snapValue(v,step));}
