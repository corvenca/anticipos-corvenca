import { NextResponse } from 'next/server';
import db from '@/db';
import bcrypt from 'bcryptjs';
import { createSession } from '@/lib/session';

export async function POST(req) {
  try {
    const body = await req.json();
    const { username, password } = body;

    if (!username || !password) {
      return NextResponse.json(
        { message: 'El usuario y la contraseña son obligatorios' },
        { status: 400 }
      );
    }

    // Lookup user
    const stmt = db.prepare('SELECT * FROM users WHERE username = ?');
    const user = stmt.get(username);

    if (!user) {
      return NextResponse.json(
        { message: 'Usuario o contraseña incorrectos' },
        { status: 401 }
      );
    }

    if (user.isActive === 0) {
       return NextResponse.json(
          { message: 'El usuario se encuentra inactivo y no puede iniciar sesión.' },
          { status: 403 }
       );
    }

    // Compare passwords
    const isValid = bcrypt.compareSync(password, user.password);

    if (!isValid) {
      return NextResponse.json(
        { message: 'Usuario o contraseña incorrectos' },
        { status: 401 }
      );
    }

    // Create session (sets the cookie automatically)
    await createSession(user.id, user.username, user.name, user.role);

    return NextResponse.json({
      message: 'Autenticación exitosa',
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Error al iniciar sesión:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor', error: error.message },
      { status: 500 }
    );
  }
}
