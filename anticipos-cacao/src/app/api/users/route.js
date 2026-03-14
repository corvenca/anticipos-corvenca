import { NextResponse } from 'next/server';
import db from '@/db';
import bcrypt from 'bcryptjs';
import { getSession } from '@/lib/session';

// LIST USERS
export async function GET() {
  try {
    const session = await getSession();
    if (!session || session.role !== 'ADMIN') {
      return NextResponse.json({ message: 'No Autorizado' }, { status: 403 });
    }

    const stmt = db.prepare('SELECT id, username, name, role, isActive, created_at, updated_at FROM users ORDER BY created_at DESC');
    const users = stmt.all();
    
    return NextResponse.json(users);
  } catch (error) {
    return NextResponse.json({ message: 'Error fetching users', error: error.message }, { status: 500 });
  }
}

// CREATE NEW USER
export async function POST(req) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'ADMIN') {
      return NextResponse.json({ message: 'No Autorizado' }, { status: 403 });
    }

    const { username, password, confirmPassword, name, role, isActive } = await req.json();

    if (!username || !password || !name || !role) {
      return NextResponse.json({ message: 'Todos los campos son obligatorios' }, { status: 400 });
    }

    if (password !== confirmPassword) {
      return NextResponse.json({ message: 'Las contraseñas no coinciden' }, { status: 400 });
    }

    // Checking if username exists
    const checkStmt = db.prepare('SELECT id FROM users WHERE username = ?');
    if (checkStmt.get(username)) {
      return NextResponse.json({ message: 'El usuario ya existe' }, { status: 409 });
    }

    const activeInt = isActive === undefined ? 1 : (isActive ? 1 : 0);

    const hash = bcrypt.hashSync(password, 10);
    const insertStmt = db.prepare('INSERT INTO users (username, password, name, role, isActive) VALUES (?, ?, ?, ?, ?)');
    const info = insertStmt.run(username, hash, name, role, activeInt);

    return NextResponse.json({ message: 'Usuario Creado', id: info.lastInsertRowid });
  } catch (error) {
    return NextResponse.json({ message: 'Error creando usuario', error: error.message }, { status: 500 });
  }
}
