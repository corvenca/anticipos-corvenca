import { NextResponse } from 'next/server';
import db from '@/db';
import { getSession } from '@/lib/session';
import bcrypt from 'bcryptjs';

// EDIT USER
export async function PUT(req, { params }) {
  try {
    const resolvedParams = await params;
    const session = await getSession();
    if (!session || session.role !== 'ADMIN') {
      return NextResponse.json({ message: 'No Autorizado' }, { status: 403 });
    }

    const { username, password, confirmPassword, name, role, isActive } = await req.json();

    if (!username || !name || !role) {
      return NextResponse.json({ message: 'El nombre, usuario y rol son obligatorios' }, { status: 400 });
    }

    const checkStmt = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?');
    if (checkStmt.get(username, resolvedParams.id)) {
      return NextResponse.json({ message: 'El usuario ya existe' }, { status: 409 });
    }

    const activeInt = isActive === undefined ? 1 : (isActive ? 1 : 0);

    let query = 'UPDATE users SET username = ?, name = ?, role = ?, isActive = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?';
    let queryParams = [username, name, role, activeInt, resolvedParams.id];

    if (password) {
      if (password !== confirmPassword) {
        return NextResponse.json({ message: 'Las contraseñas no coinciden' }, { status: 400 });
      }
      const hash = bcrypt.hashSync(password, 10);
      query = 'UPDATE users SET username = ?, name = ?, role = ?, isActive = ?, password = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?';
      queryParams = [username, name, role, activeInt, hash, resolvedParams.id];
    }

    const stmt = db.prepare(query);
    const result = stmt.run(...queryParams);

    if (result.changes === 0) {
      return NextResponse.json({ message: 'Usuario no encontrado' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Usuario Actualizado' });
  } catch (error) {
    return NextResponse.json({ message: 'Error actualizando usuario', error: error.message }, { status: 500 });
  }
}

// DELETE USER
export async function DELETE(req, { params }) {
  try {
    // Await params object parsing natively in Next15 dynamic routes
    const resolvedParams = await params;
    
    const session = await getSession();
    if (!session || session.role !== 'ADMIN') {
      return NextResponse.json({ message: 'No Autorizado' }, { status: 403 });
    }

    // You cannot delete yourself
    if (resolvedParams.id == session.userId) {
      return NextResponse.json({ message: 'No puedes eliminar tu propia cuenta' }, { status: 403 });
    }

    const stmt = db.prepare('DELETE FROM users WHERE id = ?');
    const result = stmt.run(resolvedParams.id);

    if (result.changes === 0) {
      return NextResponse.json({ message: 'Usuario no encontrado' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Usuario Eliminado' });
  } catch (error) {
    return NextResponse.json({ message: 'Error eliminando usuario', error: error.message }, { status: 500 });
  }
}
