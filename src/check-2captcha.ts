import { Solver } from '2captcha-ts';

const s = new Solver('test');
const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(s)).filter(m => m !== 'constructor');
console.log('Available methods:', methods.join(', '));
