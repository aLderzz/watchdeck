/**
 * Zip helpers shared by the Kodi build scripts (Phase 13 add-on zip, and the
 * repository add-on for automatic updates). No npm packages: Node's own zlib
 * does the compressing.
 */
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

/**
 * A plain zip (deflate, no zip64; fine below 4 GB). Kodi unzips it with its
 * own code, so it is kept to the basics. Unix permissions are stored too, but
 * service.py sets the "may run" flag on node itself in case they're lost.
 */
export function writeZip(target, files) {
	const parts = [];
	const central = [];
	let offset = 0;
	for (const { name, data, mode } of files) {
		const nameBuf = Buffer.from(name, 'utf8');
		const packed = deflateRawSync(data, { level: 9 });
		const crc = crc32(data);
		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(20, 4); // version needed
		local.writeUInt16LE(0x0800, 6); // UTF-8 names
		local.writeUInt16LE(8, 8); // deflate
		local.writeUInt32LE(0, 10); // time and date: not needed
		local.writeUInt32LE(crc, 14);
		local.writeUInt32LE(packed.length, 18);
		local.writeUInt32LE(data.length, 22);
		local.writeUInt16LE(nameBuf.length, 26);
		local.writeUInt16LE(0, 28);
		parts.push(local, nameBuf, packed);

		const entry = Buffer.alloc(46);
		entry.writeUInt32LE(0x02014b50, 0);
		entry.writeUInt16LE((3 << 8) | 20, 4); // made by Unix, so the permissions below count
		entry.writeUInt16LE(20, 6);
		entry.writeUInt16LE(0x0800, 8);
		entry.writeUInt16LE(8, 10);
		entry.writeUInt32LE(0, 12);
		entry.writeUInt32LE(crc, 16);
		entry.writeUInt32LE(packed.length, 20);
		entry.writeUInt32LE(data.length, 24);
		entry.writeUInt16LE(nameBuf.length, 28);
		entry.writeUInt32LE(((0o100000 | mode) << 16) >>> 0, 38); // regular file + permissions
		entry.writeUInt32LE(offset, 42);
		central.push(entry, nameBuf);
		offset += local.length + nameBuf.length + packed.length;
	}
	const centralSize = central.reduce((n, b) => n + b.length, 0);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(files.length, 8);
	end.writeUInt16LE(files.length, 10);
	end.writeUInt32LE(centralSize, 12);
	end.writeUInt32LE(offset, 16);
	writeFileSync(target, Buffer.concat([...parts, ...central, end]));
}

/** Every file under dir, as paths relative to base. */
export function listFiles(dir, base = dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
		const full = path.join(dir, d.name);
		return d.isDirectory() ? listFiles(full, base) : [path.relative(base, full)];
	});
}
