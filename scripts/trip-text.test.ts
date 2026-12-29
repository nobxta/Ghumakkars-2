import assert from 'node:assert/strict';
import { blocks, calmCaps, dayText, dayTitle, lengthInWords, listItem, listItems, pickupPoints, plain } from '../lib/trip-text';

// Run: npx tsx scripts/trip-text.test.ts
assert.equal(plain('**Hello** 🏔️ world  \r\n\r\n\r\n\r\nNext'), 'Hello world\n\nNext');
assert.equal(plain('Snow ❄️2 nights #1'), 'Snow 2 nights #1');
assert.equal(calmCaps('DELHI TO SHIMLA BY AC BUS'), 'Delhi to Shimla by AC Bus');
assert.equal(calmCaps('AC bus'), 'AC bus');
assert.equal(listItem('❌ Lunch and drinks.'), 'Lunch and drinks');
assert.equal(listItem('Snacks, tips, etc.'), 'Snacks, tips, etc.');
assert.deepEqual(listItems(['', null, ' - bonfire']), ['Bonfire']);
assert.deepEqual(listItems(null), []);
assert.equal(dayTitle('DAY 02 – MCLEODGANJ EXPLORATION | SIGHTSEEING'), 'Mcleodganj Exploration – Sightseeing');
assert.equal(dayTitle('Day 3'), '');
assert.deepEqual(dayText('Drive to Kasol.', ['Meal :- Dinner']), { text: ['Drive to Kasol.'], points: [], meals: 'Dinner' });
assert.deepEqual(dayText('Reach Manali\nCheck in', ['check in', '']), { text: [], points: ['Reach Manali', 'Check in'], meals: '' });
assert.deepEqual(dayText(null, null), { text: [], points: [], meals: '' });
assert.deepEqual(blocks('Jibhi Trip\nCome with us.\nTrip Highlights\n- Waterfall\nGHUMAKKARS – Adventures Beyond Limits.'), [{ kind: 'text', text: 'Come with us.' }]);
assert.deepEqual(blocks(''), []);
assert.equal(lengthInWords('8N 9D', 8), '9 days, 8 nights');
assert.deepEqual(pickupPoints(['DELHI', '', 'Delhi', 'Akshardham Metro Parking(Delhi)']), [
  { value: 'DELHI', label: 'Delhi' }, { value: 'Akshardham Metro Parking(Delhi)', label: 'Akshardham Metro Parking (Delhi)' },
]);
assert.deepEqual(pickupPoints(null), []);
console.log('trip-text: all passed');
