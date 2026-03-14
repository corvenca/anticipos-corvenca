import { NextResponse } from 'next/server';
import db from '@/db';
import { getSession } from '@/lib/session';

export async function PUT(request, { params }) {
    try {
        const session = await getSession();
        if (!session || session.role === 'CONSULTA') {
            return NextResponse.json({ message: 'No Autorizado: Nivel de acceso insuficiente.' }, { status: 403 });
        }

        const paramsAwaited = await params;
        if (!paramsAwaited?.codigo) {
            return NextResponse.json({ message: "Parametro codigo faltante" }, { status: 400 });
        }

        const data = await request.json();
        let { nombre_apellido, direccion, cedula, telefono } = data;
        const codigo = paramsAwaited.codigo;

        nombre_apellido = (nombre_apellido || '').toUpperCase().trim();
        direccion = (direccion || '').toUpperCase().trim();
        cedula = (cedula || '').trim();
        telefono = (telefono || '').trim();

        if (!nombre_apellido || !direccion || !cedula || !telefono) {
            return NextResponse.json(
                { code: 'REQUIRED_FIELDS', message: 'Complete todos los campos obligatorios.' },
                { status: 400 }
            );
        }

        const normalizedName = nombre_apellido.replace(/\s+/g, '');
        const existingName = db.prepare("SELECT codigo FROM producers WHERE REPLACE(UPPER(nombre_apellido), ' ', '') = ? AND codigo != ?").get(normalizedName, codigo);
        if (existingName) {
            return NextResponse.json(
                { code: 'DUPLICATE_NOMBRE', message: 'El nombre ya está registrado.' },
                { status: 409 }
            );
        }

        const existingCedula = db.prepare('SELECT codigo FROM producers WHERE cedula = ? AND codigo != ?').get(cedula, codigo);
        if (existingCedula) {
            return NextResponse.json(
                { code: 'DUPLICATE_CEDULA', message: 'La cédula ya está registrada.' },
                { status: 409 }
            );
        }

        const stmt = db.prepare(`
      UPDATE producers 
      SET nombre_apellido = ?, direccion = ?, cedula = ?, telefono = ?
      WHERE codigo = ?
    `);

        const result = stmt.run(nombre_apellido, direccion, cedula, telefono, codigo);

        if (result.changes === 0) {
            return NextResponse.json({ error: 'Productor no encontrado' }, { status: 404 });
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function DELETE(request, { params }) {
    try {
        const session = await getSession();
        if (!session || session.role !== 'ADMIN') {
            return NextResponse.json({ message: 'No Autorizado: Eliminar requiere privilegios de Administrador.' }, { status: 403 });
        }

        const paramsAwaited = await params;
        if (!paramsAwaited?.codigo) {
            return NextResponse.json({ message: "Parametro codigo faltante" }, { status: 400 });
        }

        const codigo = decodeURIComponent(paramsAwaited.codigo).trim();

        console.log(`Intentando eliminar productor con código: "${codigo}"`);

        const hasOperations = db.prepare('SELECT COUNT(*) as count FROM operations WHERE codigo_productor = ?').get(codigo);
        console.log(`Operaciones encontradas para "${codigo}":`, hasOperations.count);

        if (hasOperations.count > 0) {
            return NextResponse.json({ message: 'No se puede eliminar: este productor tiene operaciones registradas.' }, { status: 409 });
        }

        // Delete producer strictly matching the exact string codigo (e.g. '0002')
        const stmt = db.prepare('DELETE FROM producers WHERE codigo = ?');
        const result = stmt.run(codigo);

        if (result.changes === 0) {
            return NextResponse.json({ error: 'Productor no encontrado' }, { status: 404 });
        }

        return NextResponse.json({ success: true, message: 'Productor eliminado correctamente.' });
    } catch (error) {
        console.error('Error in DELETE /api/producers/[codigo]:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
