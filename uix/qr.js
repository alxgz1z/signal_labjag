/**
 * Code for /uix/qr.js
 *
 * Signal - QR encoder
 *
 * Turns a short string into a QR matrix and an SVG of it, with no network call
 * and no third-party script. That is the whole reason this exists rather than
 * an image API: the only thing Signal ever needs a QR of is a storyboard invite
 * link, and the invite link carries the access code. Handing that to a QR
 * service would publish the secret to a stranger's logs, so the pixels get made
 * here.
 *
 * Byte mode only, minimum version for the requested correction level, full mask
 * scoring — the ordinary QR everything scans. Alphanumeric mode would be
 * tighter but its charset has no lowercase, no `?` and no `=`, which is most of
 * an invite URL.
 *
 * encode() returns a plain boolean matrix and touches no DOM, so it can be run
 * and diffed outside a browser; toSVG() is the thin part that draws it.
 *
 * @version 8.8 Samara
 * @author Alex & Claude
 */

(function () {
	'use strict';

	/* ======================================================================
	   Tables
	   ====================================================================== */

	/*
	 * Indexed by version 1–40; slot 0 is padding so the version number can be
	 * the index. Between the two of them these fix every block size: the raw
	 * module count gives the total codewords a version holds, the blocks divide
	 * it, and what is left over after the error correction is the data.
	 */
	const ECC_CODEWORDS_PER_BLOCK = {
		L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
		M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
		Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
		H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
	};

	const NUM_BLOCKS = {
		L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
		M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
		Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
		H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
	};

	/** The two bits the format field uses for a level, which are not L<Q<M<H order. */
	const ECC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

	/* ======================================================================
	   Geometry
	   ====================================================================== */

	/** Every module a version has, minus the function patterns it reserves. */
	function rawDataModules(version) {
		let result = (16 * version + 128) * version + 64;
		if (version >= 2) {
			const numAlign = Math.floor(version / 7) + 2;
			result -= (25 * numAlign - 10) * numAlign - 55;
			if (version >= 7) result -= 36;
		}
		return result;
	}

	function dataCodewords(version, ecc) {
		return Math.floor(rawDataModules(version) / 8)
			- ECC_CODEWORDS_PER_BLOCK[ecc][version] * NUM_BLOCKS[ecc][version];
	}

	/**
	 * Where the alignment patterns sit.
	 *
	 * Spaced evenly from the bottom-right back toward the fixed one at 6, which
	 * is why the loop fills the array backwards.
	 */
	function alignmentPositions(version) {
		if (version === 1) return [];
		const numAlign = Math.floor(version / 7) + 2;
		const step = version === 32
			? 26
			: Math.floor((version * 4 + numAlign * 2 + 1) / (numAlign * 2 - 2)) * 2;
		const result = [6];
		for (let pos = version * 4 + 17 - 7; result.length < numAlign; pos -= step) {
			result.splice(1, 0, pos);
		}
		return result;
	}

	/* ======================================================================
	   Reed-Solomon over GF(256)
	   ====================================================================== */

	const EXP = new Uint8Array(512);
	const LOG = new Uint8Array(256);
	(function buildTables() {
		let x = 1;
		for (let i = 0; i < 255; i++) {
			EXP[i] = x;
			LOG[x] = i;
			x <<= 1;
			if (x & 0x100) x ^= 0x11d;
		}
		for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
	}());

	function gfMul(a, b) {
		if (a === 0 || b === 0) return 0;
		return EXP[LOG[a] + LOG[b]];
	}

	function generatorPoly(degree) {
		let poly = [1];
		for (let i = 0; i < degree; i++) {
			const next = new Array(poly.length + 1).fill(0);
			for (let j = 0; j < poly.length; j++) {
				next[j] ^= poly[j];
				next[j + 1] ^= gfMul(poly[j], EXP[i]);
			}
			poly = next;
		}
		return poly;
	}

	/** The remainder of the data polynomial divided by the generator. */
	function eccBytes(data, degree) {
		const gen = generatorPoly(degree);
		const remainder = new Array(degree).fill(0);
		for (let i = 0; i < data.length; i++) {
			const factor = data[i] ^ remainder.shift();
			remainder.push(0);
			for (let j = 0; j < degree; j++) {
				remainder[j] ^= gfMul(gen[j + 1], factor);
			}
		}
		return remainder;
	}

	/* ======================================================================
	   Bitstream
	   ====================================================================== */

	function toUtf8Bytes(text) {
		if (typeof TextEncoder === 'function') return Array.from(new TextEncoder().encode(text));
		return Array.from(unescape(encodeURIComponent(text)), (c) => c.charCodeAt(0));
	}

	function buildCodewords(bytes, version, ecc) {
		const capacity = dataCodewords(version, ecc);
		const bits = [];
		const push = (value, length) => {
			for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
		};

		push(0b0100, 4);                                   // byte mode
		push(bytes.length, version < 10 ? 8 : 16);         // and how many of them
		bytes.forEach((b) => push(b, 8));

		// Terminator, then out to a byte boundary, then the two pad bytes
		// alternating until the version is full.
		push(0, Math.min(4, capacity * 8 - bits.length));
		while (bits.length % 8 !== 0) bits.push(0);

		const codewords = [];
		for (let i = 0; i < bits.length; i += 8) {
			codewords.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0));
		}
		for (let i = 0; codewords.length < capacity; i++) {
			codewords.push(i % 2 === 0 ? 0xec : 0x11);
		}
		return codewords;
	}

	/**
	 * Split into blocks, give each its own error correction, then interleave.
	 *
	 * The interleaving is what makes a scratch across the symbol survivable: a
	 * contiguous smear on the printed code lands one or two codewords in each
	 * block rather than wiping one block out entirely.
	 */
	function interleave(codewords, version, ecc) {
		const numBlocks = NUM_BLOCKS[ecc][version];
		const eccLen = ECC_CODEWORDS_PER_BLOCK[ecc][version];
		const shortLen = Math.floor(codewords.length / numBlocks);
		const numShort = numBlocks - (codewords.length % numBlocks);

		const dataBlocks = [];
		const eccBlocks = [];
		for (let i = 0, offset = 0; i < numBlocks; i++) {
			const length = shortLen + (i < numShort ? 0 : 1);
			const block = codewords.slice(offset, offset + length);
			offset += length;
			dataBlocks.push(block);
			eccBlocks.push(eccBytes(block, eccLen));
		}

		const result = [];
		for (let i = 0; i <= shortLen; i++) {
			dataBlocks.forEach((block) => {
				if (i < block.length) result.push(block[i]);
			});
		}
		for (let i = 0; i < eccLen; i++) {
			eccBlocks.forEach((block) => result.push(block[i]));
		}
		return result;
	}

	/* ======================================================================
	   The matrix
	   ====================================================================== */

	function drawFunctionPatterns(modules, reserved, version) {
		const size = modules.length;
		const set = (row, col, dark) => {
			if (row < 0 || col < 0 || row >= size || col >= size) return;
			modules[row][col] = dark;
			reserved[row][col] = true;
		};

		// Three finders, each with the light separator around it.
		[[0, 0], [0, size - 7], [size - 7, 0]].forEach(([top, left]) => {
			for (let r = -1; r <= 7; r++) {
				for (let c = -1; c <= 7; c++) {
					const dist = Math.max(Math.abs(r - 3), Math.abs(c - 3));
					set(top + r, left + c, dist !== 2 && dist !== 4);
				}
			}
		});

		// Alignment patterns, except where a finder already owns the corner.
		const positions = alignmentPositions(version);
		positions.forEach((row) => {
			positions.forEach((col) => {
				const corner = (row === 6 && col === 6)
					|| (row === 6 && col === size - 7)
					|| (row === size - 7 && col === 6);
				if (corner) return;
				for (let r = -2; r <= 2; r++) {
					for (let c = -2; c <= 2; c++) {
						set(row + r, col + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
					}
				}
			});
		});

		// Timing rows.
		for (let i = 8; i < size - 8; i++) {
			set(6, i, i % 2 === 0);
			set(i, 6, i % 2 === 0);
		}

		// The strips the format bits will fill, then the lone dark module that
		// sits at the end of the bottom-left one.
		for (let i = 0; i <= 8; i++) {
			if (i === 6) continue;
			set(8, i, false);
			set(i, 8, false);
		}
		for (let i = 0; i < 8; i++) {
			set(8, size - 1 - i, false);
			set(size - 1 - i, 8, false);
		}
		set(size - 8, 8, true);

		// Version blocks, from 7 up.
		if (version >= 7) {
			let rem = version;
			for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
			const bits = (version << 12) | rem;
			for (let i = 0; i < 18; i++) {
				const bit = ((bits >>> i) & 1) === 1;
				set(Math.floor(i / 3), size - 11 + (i % 3), bit);
				set(size - 11 + (i % 3), Math.floor(i / 3), bit);
			}
		}
	}

	function drawFormatBits(modules, version, ecc, mask) {
		const size = modules.length;
		const data = (ECC_FORMAT_BITS[ecc] << 3) | mask;
		let rem = data;
		for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
		const bits = ((data << 10) | rem) ^ 0x5412;
		const bit = (i) => ((bits >>> i) & 1) === 1;

		// One copy hugs the top-left finder, the other splits between the two far
		// finders, so a symbol with a damaged corner still says which mask it used.
		for (let i = 0; i <= 5; i++) modules[i][8] = bit(i);
		modules[7][8] = bit(6);
		modules[8][8] = bit(7);
		modules[8][7] = bit(8);
		for (let i = 9; i < 15; i++) modules[8][14 - i] = bit(i);

		for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = bit(i);
		for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = bit(i);
		modules[size - 8][8] = true;
	}

	/** Zigzag up and down two-module columns from the bottom right, skipping column 6. */
	function placeCodewords(modules, reserved, data) {
		const size = modules.length;
		let bit = 0;
		for (let right = size - 1; right >= 1; right -= 2) {
			if (right === 6) right = 5;
			for (let vert = 0; vert < size; vert++) {
				for (let j = 0; j < 2; j++) {
					const col = right - j;
					const upward = ((right + 1) & 2) === 0;
					const row = upward ? size - 1 - vert : vert;
					if (reserved[row][col]) continue;
					// Past the end of the data the remainder modules stay light,
					// which is what the spec asks for.
					modules[row][col] = bit < data.length * 8
						&& ((data[bit >>> 3] >>> (7 - (bit & 7))) & 1) === 1;
					bit++;
				}
			}
		}
	}

	function maskBit(mask, row, col) {
		switch (mask) {
			case 0: return (row + col) % 2 === 0;
			case 1: return row % 2 === 0;
			case 2: return col % 3 === 0;
			case 3: return (row + col) % 3 === 0;
			case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
			case 5: return ((row * col) % 2) + ((row * col) % 3) === 0;
			case 6: return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
			default: return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
		}
	}

	/**
	 * The spec's four penalty rules, scored so the least ugly mask wins.
	 *
	 * Ugly here means hard to scan: long same-colour runs, solid blocks, shapes
	 * a reader could mistake for a finder, and an overall balance far from half
	 * dark.
	 */
	function penalty(modules) {
		const size = modules.length;
		let score = 0;
		let dark = 0;

		for (let i = 0; i < size; i++) {
			for (const horizontal of [true, false]) {
				let runColour = false;
				let runLength = 0;
				const history = [0, 0, 0, 0, 0, 0, 0];

				for (let j = 0; j < size; j++) {
					const value = horizontal ? modules[i][j] : modules[j][i];
					if (value === runColour) {
						runLength++;
						if (runLength === 5) score += 3;
						else if (runLength > 5) score += 1;
					} else {
						addRun(history, runLength, size);
						if (!runColour) score += finderPenalty(history) * 40;
						runColour = value;
						runLength = 1;
					}
					if (horizontal && value) dark++;
				}
				// Terminate the line the way the spec does: as if the quiet zone
				// were one more light run.
				score += terminatePenalty(history, runColour, runLength, size) * 40;
			}
		}

		for (let row = 0; row < size - 1; row++) {
			for (let col = 0; col < size - 1; col++) {
				const value = modules[row][col];
				if (value === modules[row][col + 1]
					&& value === modules[row + 1][col]
					&& value === modules[row + 1][col + 1]) {
					score += 3;
				}
			}
		}

		const total = size * size;
		const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
		return score + k * 10;
	}

	function addRun(history, runLength, size) {
		if (history[0] === 0) runLength += size; // the quiet zone before the first run
		history.pop();
		history.unshift(runLength);
	}

	/** How many 1:1:3:1:1 finder lookalikes the last runs make. */
	function finderPenalty(history) {
		const n = history[1];
		const core = n > 0
			&& history[2] === n && history[3] === n * 3 && history[4] === n && history[5] === n;
		return (core && history[0] >= n * 4 && history[6] >= n ? 1 : 0)
			+ (core && history[6] >= n * 4 && history[0] >= n ? 1 : 0);
	}

	function terminatePenalty(history, runColour, runLength, size) {
		if (runColour) {
			addRun(history, runLength, size);
			runLength = 0;
		}
		runLength += size; // the quiet zone after the last run
		addRun(history, runLength, size);
		return finderPenalty(history);
	}

	/* ======================================================================
	   Public
	   ====================================================================== */

	/**
	 * Encode text as a QR matrix.
	 *
	 * Returns `{ version, size, modules }`, where modules is a size×size array
	 * of booleans, true meaning dark. No quiet zone: that is the drawer's job.
	 */
	function encode(text, options = {}) {
		const ecc = ECC_CODEWORDS_PER_BLOCK[options.ecc] ? options.ecc : 'M';
		const bytes = toUtf8Bytes(String(text ?? ''));

		let version = 0;
		for (let candidate = 1; candidate <= 40; candidate++) {
			const headerBits = 4 + (candidate < 10 ? 8 : 16);
			if (headerBits + bytes.length * 8 <= dataCodewords(candidate, ecc) * 8) {
				version = candidate;
				break;
			}
		}
		if (!version) throw new Error('Too much text for one QR code.');

		const size = version * 4 + 17;
		const modules = Array.from({ length: size }, () => new Array(size).fill(false));
		const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

		drawFunctionPatterns(modules, reserved, version);
		placeCodewords(modules, reserved, interleave(buildCodewords(bytes, version, ecc), version, ecc));

		// Try all eight masks and keep the best-scoring one, undoing each attempt
		// before the next so the comparison is fair.
		let best = 0;
		let bestScore = Infinity;
		for (let mask = 0; mask < 8; mask++) {
			applyMask(modules, reserved, mask);
			drawFormatBits(modules, version, ecc, mask);
			const score = penalty(modules);
			if (score < bestScore) {
				bestScore = score;
				best = mask;
			}
			applyMask(modules, reserved, mask);
		}
		applyMask(modules, reserved, best);
		drawFormatBits(modules, version, ecc, best);

		return { version, size, modules, mask: best };
	}

	/** Masking is its own inverse, so this both applies and removes. */
	function applyMask(modules, reserved, mask) {
		for (let row = 0; row < modules.length; row++) {
			for (let col = 0; col < modules.length; col++) {
				if (!reserved[row][col] && maskBit(mask, row, col)) {
					modules[row][col] = !modules[row][col];
				}
			}
		}
	}

	/**
	 * Draw an encoded matrix as an SVG element.
	 *
	 * Dark on light and never the theme's colours: a QR inverted for dark mode
	 * fails on a good share of phone cameras, and the four-module quiet zone is
	 * as load-bearing as the pattern itself.
	 */
	function toSVG(text, options = {}) {
		const { size, modules } = encode(text, options);
		const quiet = options.quiet ?? 4;
		const extent = size + quiet * 2;

		let path = '';
		for (let row = 0; row < size; row++) {
			for (let col = 0; col < size; col++) {
				if (modules[row][col]) path += `M${col + quiet} ${row + quiet}h1v1h-1z`;
			}
		}

		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.setAttribute('viewBox', `0 0 ${extent} ${extent}`);
		svg.setAttribute('shape-rendering', 'crispEdges');
		svg.setAttribute('role', 'img');
		svg.setAttribute('aria-label', options.label || 'QR code');
		// Inline style rather than a fill attribute: a fill attribute is a
		// presentation attribute, which any `svg { fill: … }` rule in the theme
		// layer would quietly win against, and a themed QR is a QR that stops
		// scanning.
		svg.innerHTML = `<rect width="${extent}" height="${extent}" style="fill:${options.light || '#ffffff'}"/>`
			+ `<path d="${path}" style="fill:${options.dark || '#000000'}"/>`;
		return svg;
	}

	window.SignalQR = { encode, toSVG };
}());
