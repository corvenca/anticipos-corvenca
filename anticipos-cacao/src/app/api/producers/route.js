import { NextResponse } from 'next/server';
import db from '@/db';
import { getSession } from '@/lib/session';

export async function GET() {
    try {
        const producers = db.prepare('SELECT * FROM producers ORDER BY nombre_apellido ASC').all();
        return NextResponse.json(producers);
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const session = await getSession();
        if (!session || session.role === 'CONSULTA') {
            return NextResponse.json({ message: 'No Autorizado: Nivel de acceso insuficiente.' }, { status: 403 });
        }

        const data = await request.json();
        let { nombre_apellido, direccion, cedula, telefono } = data;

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

        // Check uniqueness ignoring spaces
        const normalizedName = nombre_apellido.replace(/\s+/g, '');
        const existingName = db.prepare("SELECT codigo FROM producers WHERE REPLACE(UPPER(nombre_apellido), ' ', '') = ?").get(normalizedName);
        if (existingName) {
            return NextResponse.json(
                { code: 'DUPLICATE_NOMBRE', message: 'El nombre ya está registrado.' },
                { status: 409 }
            );
        }

        const existingCedula = db.prepare('SELECT codigo FROM producers WHERE cedula = ?').get(cedula);
        if (existingCedula) {
            return NextResponse.json(
                { code: 'DUPLICATE_CEDULA', message: 'La cédula ya está registrada.' },
                { status: 409 }
            );
        }

        // Auto-generate codigo
        const maxCodeRow = db.prepare('SELECT MAX(CAST(codigo AS INTEGER)) as max_code FROM producers').get();
        let nextCodeNum = 1;
        if (maxCodeRow && maxCodeRow.max_code) {
            nextCodeNum = maxCodeRow.max_code + 1;
        }
        const codigo = nextCodeNum.toString().padStart(4, '0');

        const stmt = db.prepare(`
      INSERT INTO producers (codigo, nombre_apellido, direccion, cedula, telefono)
      VALUES (?, ?, ?, ?, ?)
    `);

        stmt.run(codigo, nombre_apellido, direccion, cedula, telefono);

        const newProducer = {
            codigo,
            nombre_apellido,
            direccion,
            cedula,
            telefono
        };

        return NextResponse.json({ success: true, producer: newProducer }, { status: 201 });
    } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
            return NextResponse.json({ error: 'El código del productor ya existe' }, { status: 400 });
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
