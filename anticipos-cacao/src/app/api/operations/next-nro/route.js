import { NextResponse } from 'next/server';
import db from '@/db';

export async function GET() {
    try {
        const result = db.prepare("SELECT nro_registro FROM operations WHERE nro_registro LIKE 'OP-%' ORDER BY CAST(SUBSTR(nro_registro, 4) AS INTEGER) DESC LIMIT 1").get();
        let nextNumber = 1;
        if (result && result.nro_registro) {
            const currentNum = parseInt(result.nro_registro.substring(3), 10);
            if (!isNaN(currentNum)) {
                nextNumber = currentNum + 1;
            }
        }
        const nextCode = `OP-${nextNumber.toString().padStart(6, '0')}`;
        return NextResponse.json({ nextCode });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
