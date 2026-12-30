import { createAsset } from './assets.js';
import type { AssetInput } from '../shared/assets.js';
import type { PGlite } from '@electric-sql/pglite';
import { practiceCases, practiceTicket } from '../shared/practice.js';
import { createTicket } from './tickets.js';

export async function seedIfEmpty(db: PGlite) {
  const result = await db.query<{ count: number }>('SELECT count(*)::int AS count FROM tickets');
  if (result.rows[0].count > 0) return;
  const assetCount = (
    await db.query<{ count: number }>('SELECT count(*)::int AS count FROM assets')
  ).rows[0].count;
  const assetIds: string[] = [];
  if (assetCount === 0) {
    const dateIn = (days: number) =>
      new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    const samples: AssetInput[] = [
      {
        assetTag: 'LAB-LAP-01',
        name: 'Support team laptop',
        type: 'laptop',
        status: 'in_use',
        condition: 'good',
        assignedTo: 'Alex Morgan (fictional)',
        location: 'Training room',
        warrantyExpiresOn: dateIn(20),
      },
      {
        assetTag: 'LAB-LAP-02',
        name: 'Spare laptop',
        type: 'laptop',
        status: 'in_stock',
        condition: 'good',
        assignedTo: '',
        location: 'Training storage',
        warrantyExpiresOn: dateIn(180),
      },
      {
        assetTag: 'LAB-DESK-01',
        name: 'Practice workstation',
        type: 'desktop',
        status: 'in_use',
        condition: 'fair',
        assignedTo: 'Training team (fictional)',
        location: 'Lab desk',
        warrantyExpiresOn: dateIn(-15),
      },
      {
        assetTag: 'LAB-PRN-01',
        name: 'Training printer',
        type: 'printer',
        status: 'maintenance',
        condition: 'needs_repair',
        assignedTo: '',
        location: 'Training storage',
        warrantyExpiresOn: dateIn(12),
      },
      {
        assetTag: 'LAB-MON-01',
        name: 'Spare monitor',
        type: 'monitor',
        status: 'in_stock',
        condition: 'good',
        assignedTo: '',
        location: 'Training storage',
        warrantyExpiresOn: null,
      },
      {
        assetTag: 'LAB-NET-01',
        name: 'Retired practice router',
        type: 'network',
        status: 'retired',
        condition: 'fair',
        assignedTo: '',
        location: 'Training storage',
        warrantyExpiresOn: dateIn(-180),
      },
    ].map(
      (asset) =>
        ({
          ...asset,
          model: 'Fictional training model',
          serialNumber: '',
          purchasedOn: dateIn(-365),
          notes: 'Fictional sample equipment. This is not a record of a real device.',
        }) as AssetInput,
    );
    for (const sample of samples) assetIds.push((await createAsset(db, sample)).asset.id);
  }
  // Reverse creation order puts the first exercise at the top of the newest-first inbox.
  for (let index = practiceCases.length - 1; index >= 0; index--) {
    const assetId =
      index === 3 || index === 4 ? assetIds[0] : index === 5 ? assetIds[3] : undefined;
    await createTicket(db, { ...practiceTicket(index), assetId });
  }
}
