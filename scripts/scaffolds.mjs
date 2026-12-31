// Zips each folder in scaffolds/ into public/downloads/jetz-<name>.zip, which
// the build copies to the site. No dependency: a zip is a few headers around
// deflated files.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'scaffolds');
const target = path.join(root, 'public', 'downloads');
// what running a scaffold in place leaves behind
const SKIP = new Set(['node_modules', 'package-lock.json', 'client.js.map']);

async function filesIn(directory, prefix = '') {
	const files = [];
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		const name = prefix + entry.name;
		if (SKIP.has(entry.name) || name === 'public/client.js') continue;
		if (entry.isDirectory()) files.push(...await filesIn(path.join(directory, entry.name), `${name}/`));
		else files.push(name);
	}
	return files.sort();
}

function zip(entries) {
	const parts = [];
	const directory = [];
	let offset = 0;
	for (const { name, data } of entries) {
		const path = Buffer.from(name);
		const packed = deflateRawSync(data);
		// version, UTF-8 names, deflate, a fixed date (1980-01-01) so output is stable
		const common = Buffer.alloc(26);
		common.writeUInt16LE(20, 0);
		common.writeUInt16LE(0x800, 2);
		common.writeUInt16LE(8, 4);
		common.writeUInt16LE(0x21, 8);
		common.writeUInt32LE(crc32(data), 10);
		common.writeUInt32LE(packed.length, 14);
		common.writeUInt32LE(data.length, 18);
		common.writeUInt16LE(path.length, 22);

		const local = Buffer.alloc(4);
		local.writeUInt32LE(0x04034b50);
		parts.push(local, common, path, packed);

		const central = Buffer.alloc(6);
		central.writeUInt32LE(0x02014b50);
		central.writeUInt16LE(20, 4);
		const tail = Buffer.alloc(14);
		tail.writeUInt32LE(offset, 10);
		directory.push(central, common, tail, path);
		offset += 30 + path.length + packed.length;
	}
	const size = directory.reduce((sum, part) => sum + part.length, 0);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50);
	end.writeUInt16LE(entries.length, 8);
	end.writeUInt16LE(entries.length, 10);
	end.writeUInt32LE(size, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...parts, ...directory, end]);
}

await mkdir(target, { recursive: true });
for (const folder of await readdir(source)) {
	const directory = path.join(source, folder);
	const entries = [];
	for (const name of await filesIn(directory)) {
		entries.push({ name: `jetz-${folder}/${name}`, data: await readFile(path.join(directory, name)) });
	}
	await writeFile(path.join(target, `jetz-${folder}.zip`), zip(entries));
	console.log(`scaffold: jetz-${folder}.zip (${entries.length} files)`);
}
