// Teste de ponta a ponta da nuvem, sem navegador.
// Uso: E2E_CODE=<código da padaria> node scripts/e2e-firestore.mjs
// Só toca em escalas/<código>. Não apaga nada e não mexe nos dados da escala (campo "data"):
// só grava um campo de teste ("e2eProbe") com merge.
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { doc, getDoc, getFirestore, serverTimestamp, setDoc, terminate } from 'firebase/firestore';

const code = process.env.E2E_CODE;
if (!code || code.length < 12) {
  console.error('Defina E2E_CODE com o código da padaria.');
  process.exit(2);
}

const app = initializeApp({
  apiKey: 'AIzaSyARE2LEh1ipqHwxu7CXKB4sAcFYd1vSJE0',
  authDomain: 'escala-trigal.firebaseapp.com',
  projectId: 'escala-trigal',
  appId: '1:1045642774496:web:6ee921b6b17bdc6942cd85',
});
const auth = getAuth(app);
const db = getFirestore(app);
const ref = doc(db, 'escalas', code);

async function retry(label, fn, tries = 8, waitMs = 15000) {
  for (let i = 1; i <= tries; i += 1) {
    try {
      return await fn();
    } catch (error) {
      const code = error?.code ?? String(error);
      console.log(`${label}: tentativa ${i}/${tries} falhou (${code})`);
      if (i === tries) throw error;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
}

let ok = false;
try {
  const cred = await signInAnonymously(auth);
  console.log('login anônimo ok, uid termina em …' + cred.user.uid.slice(-4));

  const before = await retry('ler', () => getDoc(ref));
  console.log('documento existe antes?', before.exists(), before.exists() ? `(campo data: ${typeof before.data().data})` : '');

  const stamp = new Date().toISOString();
  await retry('gravar', () => setDoc(ref, { e2eProbe: stamp, e2eAt: serverTimestamp() }, { merge: true }));
  console.log('gravou e2eProbe =', stamp);

  const after = await retry('reler', () => getDoc(ref, { source: 'server' }));
  const back = after.data()?.e2eProbe;
  console.log('leu de volta =', back);
  if (back !== stamp) throw new Error('o valor lido não é o que foi gravado');
  if (before.exists() && typeof before.data().data === 'string' && after.data().data !== before.data().data) {
    throw new Error('o campo data mudou, e não devia');
  }
  ok = true;
} catch (error) {
  console.error('FALHOU:', error?.code ?? error);
} finally {
  await terminate(db).catch(() => undefined);
  await deleteApp(app).catch(() => undefined);
}
console.log(ok ? 'E2E OK' : 'E2E FALHOU');
process.exit(ok ? 0 : 1);
