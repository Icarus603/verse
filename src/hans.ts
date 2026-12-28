// 簡繁：打進來的簡體字換成模型認得的繁體；要看簡體時，寫出來的詩再換回去
import * as cn2t from 'opencc-js/cn2t';
import * as t2cn from 'opencc-js/t2cn';

const toT = cn2t.Converter({ from: 'cn', to: 'tw' });
const toS = t2cn.Converter({ from: 'tw', to: 'cn' });
export const toHant = (s: string) => toT(s);
export const toHans = (s: string) => toS(s);
