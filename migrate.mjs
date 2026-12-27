import {openDatabase,migrate,repository} from '../src/db.mjs';
import {seed,seedProductionStaff,seedProductionFleet} from '../src/settings.mjs';
import {bootstrap} from '../src/accounts.mjs';

const db=await openDatabase();
try {
  await migrate(db,true);
  const repo=repository(db,true);
  await repo.write(async tx=>{await seed(tx);await seedProductionStaff(tx);await seedProductionFleet(tx);});
  await bootstrap(repo,process.env);
  console.log('Migración y catálogos iniciales completos.');
} finally {
  await db.close();
}
