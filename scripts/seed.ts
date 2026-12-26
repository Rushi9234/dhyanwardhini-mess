import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { createClient } from '@supabase/supabase-js';

const SAMPLE_STUDENTS = [
  ['Aarav Kulkarni', 'A-101'],
  ['Sneha Deshmukh', 'A-102'],
  ['Rohan Pawar', 'A-103'],
  ['Pooja Shinde', 'A-104'],
  ['Aditya Joshi', 'A-105'],
  ['Neha Gaikwad', 'A-106'],
  ['Omkar Bhosale', 'A-107'],
  ['Isha Chavan', 'A-108'],
  ['Kunal More', 'A-109'],
  ['Riya Sawant', 'A-110'],
  ['Yash Kadam', 'B-101'],
  ['Tanvi Naik', 'B-102'],
  ['Rushikesh Jadhav', 'B-103'],
  ['Pranav Salunkhe', 'B-104'],
  ['Anjali Mane', 'B-105'],
  ['Siddharth Kale', 'B-106'],
  ['Mrunal Patil', 'B-107'],
  ['Vedant Thorat', 'B-108'],
  ['Shruti Gokhale', 'B-109'],
  ['Harsh Wagh', 'B-110'],
];

async function main() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();

  if (!url || !key) {
    console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.');
    process.exit(1);
  }

  const sb = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { count, error: countErr } = await sb
    .from('students')
    .select('id', { count: 'exact', head: true });

  if (countErr) {
    console.error('Failed to query students:', countErr.message);
    process.exit(1);
  }

  if ((count ?? 0) > 0) {
    console.error(`Refusing to run: ${count} students already exist.`);
    process.exit(1);
  }

  const rl = readline.createInterface({ input, output });
  const password = (await rl.question('Enter initial admin password (min 6 chars): ')).trim();
  rl.close();

  if (password.length < 6) {
    console.error('Admin password must be at least 6 characters.');
    process.exit(1);
  }

  const adminHash = await bcrypt.hash(password, 12);
  const { error: setErr } = await sb.from('settings').upsert({
    id: true,
    lunch_deadline: '10:30:00',
    dinner_deadline: '17:30:00',
    admin_password_hash: adminHash,
    admin_session_version: 1,
  });

  if (setErr) {
    console.error('Failed to create settings:', setErr.message);
    process.exit(1);
  }

  const todayIst = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const printed: { id: number; name: string; room: string; pin: string }[] = [];

  for (const [name, room] of SAMPLE_STUDENTS) {
    const pin = String(crypto.randomInt(100000, 1000000));
    const pinHash = await bcrypt.hash(pin, 12);
    const { data, error } = await sb
      .from('students')
      .insert({
        name,
        room,
        pin_hash: pinHash,
        must_change_pin: true,
        join_date: todayIst,
      })
      .select('id')
      .single();

    if (error || !data) {
      console.error(`Failed to insert ${name}:`, error?.message);
      process.exit(1);
    }

    printed.push({ id: data.id, name, room, pin });
  }

  console.log('\nSeeded 20 students. Save these one-time PINs now:\n');
  for (const row of printed) {
    console.log(`ID ${row.id} | ${row.name} (${row.room}) | PIN: ${row.pin}`);
  }
}

main();
