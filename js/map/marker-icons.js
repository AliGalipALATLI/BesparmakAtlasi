/**
 * Kategori bazlı harita işaretçi glifleri.
 *
 * C++ sürümünde `QPainter` ile çizilen vektör yolların Canvas2D karşılığıdır.
 * Glifler birim kare koordinat sisteminde [-1, 1] aralığında tanımlanır ve
 * verilen yarıçapa ölçeklenir.
 *
 * Kural: her glif **dolu** beyaz siluet olarak çizilir. İşaretçi yarıçapı
 * 8 px olduğu için ince çizgili glifler (çizgi kalınlığı ≈ 1 px) bulutlaşır
 * ve türler birbirine karışır. Dolu siluetler küçük ölçekte de okunur;
 * yapının içindeki boşluklar (kapı, kemer, mazgal) işaretçinin kendi rengiyle
 * **kesilir** (`cut*` yardımcıları).
 *
 * C++ karşılığı: `src/map/MarkerIcons.{hpp,cpp}`
 */

export const MarkerKind = Object.freeze({
	Generic: 'Generic',
	Village: 'Village',
	Mosque: 'Mosque',
	Mescit: 'Mescit',
	Hamam: 'Hamam',
	Bedesten: 'Bedesten',
	Library: 'Library',
	Madrasa: 'Madrasa',
	School: 'School',
	Tomb: 'Tomb',
	Church: 'Church',
	Convent: 'Convent',
	Castle: 'Castle',
	Tower: 'Tower',
	Palace: 'Palace',
	Museum: 'Museum',
	Inn: 'Inn',
	Bazaar: 'Bazaar',
	House: 'House',
	Natural: 'Natural',
});

/**
 * @param {string} category
 * @returns {string}
 */
export function markerKindForCategory(category) {
	switch (category) {
		case 'Mosque':
		case 'MosqueCourtyard':
			return MarkerKind.Mosque;
		case 'Mescit':
			return MarkerKind.Mescit;
		case 'Hamam':
			return MarkerKind.Hamam;
		case 'Bedesten':
			return MarkerKind.Bedesten;
		case 'Library':
			return MarkerKind.Library;
		case 'Madrasa':
			return MarkerKind.Madrasa;
		case 'School':
			return MarkerKind.School;
		case 'Tomb':
			return MarkerKind.Tomb;
		case 'Church':
			return MarkerKind.Church;
		case 'Convent':
		case 'Tekke':
			return MarkerKind.Convent;
		case 'Castle':
			return MarkerKind.Castle;
		case 'Tower':
			return MarkerKind.Tower;
		case 'Military':
			return MarkerKind.Castle;
		case 'Palace':
			return MarkerKind.Palace;
		case 'Museum':
		case 'AncientCity':
			return MarkerKind.Museum;
		case 'Inn':
			return MarkerKind.Inn;
		case 'Bazaar':
			return MarkerKind.Bazaar;
		case 'House':
			return MarkerKind.House;
		case 'Village':
			return MarkerKind.Village;
		case 'Natural':
			return MarkerKind.Natural;
		default:
			return MarkerKind.Generic;
	}
}

// ---------------------------------------------------------------- çizim yardımcıları

/**
 * @param {number} value
 * @param {number} radius
 * @returns {number}
 */
function u(value, radius) {
	return value * radius;
}

/**
 * Dolu dikdörtgen.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 */
function fillRect(ctx, x, y, width, height) {
	ctx.beginPath();
	ctx.rect(x, y, width, height);
	ctx.fill();
}

/**
 * Dolu çokgen.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number[]} points dünya koordinat listesi
 */
function fillPolygon(ctx, points) {
	if (points.length < 3) {
		return;
	}
	ctx.beginPath();
	ctx.moveTo(points[0], points[1]);
	for (let i = 2; i < points.length; i += 2) {
		ctx.lineTo(points[i], points[i + 1]);
	}
	ctx.closePath();
	ctx.fill();
}

/**
 * Dolu daire.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 */
function fillCircle(ctx, cx, cy, radius) {
	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.fill();
}

/**
 * Yarım elips biçiminde dolu kubbe.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy kubbenin oturduğu taban çizgisi
 * @param {number} rx
 * @param {number} ry
 */
function fillDome(ctx, cx, cy, rx, ry) {
	ctx.beginPath();
	ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, Math.PI * 2);
	ctx.closePath();
	ctx.fill();
}

/**
 * Silueti kesen yardımcı: işaretçinin kendi rengiyle doldurulur.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} color
 */
function beginCut(ctx, color) {
	ctx.save();
	ctx.fillStyle = color;
}

/**
 * Kesme işlemini tamamlar.
 *
 * @param {CanvasRenderingContext2D} ctx
 */
function endCut(ctx) {
	ctx.restore();
}

/**
 * Dikdörtgen boşluk.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @param {string} color
 */
function cutRect(ctx, x, y, width, height, color) {
	beginCut(ctx, color);
	fillRect(ctx, x, y, width, height);
	endCut(ctx);
}

/**
 * Daire boşluk.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function cutCircle(ctx, cx, cy, radius, color) {
	beginCut(ctx, color);
	fillCircle(ctx, cx, cy, radius);
	endCut(ctx);
}

/**
 * Kemer boşluğu (kapı). Yuvarlak ya da sivri.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} baseY kapının oturduğu taban çizgisi
 * @param {number} halfWidth
 * @param {number} height
 * @param {string} color
 * @param {boolean} [pointed] sivri kemer
 */
function cutArch(ctx, cx, baseY, halfWidth, height, color, pointed = false) {
	beginCut(ctx, color);
	ctx.beginPath();
	ctx.moveTo(cx - halfWidth, baseY);
	ctx.lineTo(cx - halfWidth, baseY - height);
	if (pointed) {
		const apex = baseY - height - halfWidth * 0.9;
		ctx.quadraticCurveTo(cx - halfWidth * 0.85, apex, cx, apex);
		ctx.quadraticCurveTo(cx + halfWidth * 0.85, apex, cx + halfWidth, baseY - height);
	} else {
		ctx.arc(cx, baseY - height, halfWidth, Math.PI, 0);
	}
	ctx.lineTo(cx + halfWidth, baseY);
	ctx.closePath();
	ctx.fill();
	endCut(ctx);
}

/**
 * Çizgi (buhar, bayrak direği gibi ince ayrıntılar).
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x1
 * @param {number} y1
 * @param {number} x2
 * @param {number} y2
 */
function strokeLine(ctx, x1, y1, x2, y2) {
	ctx.beginPath();
	ctx.moveTo(x1, y1);
	ctx.lineTo(x2, y2);
	ctx.stroke();
}

// ---------------------------------------------------------------- glifler

/**
 * Cami glifi — kubbe, gövde ve tek minaret.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawMosque(ctx, cx, cy, radius, color) {
	// Minaret (sağda)
	fillRect(ctx, cx + u(0.6, radius), cy + u(-0.42, radius), u(0.16, radius), u(1.04, radius));
	fillRect(ctx, cx + u(0.54, radius), cy + u(-0.56, radius), u(0.28, radius), u(0.14, radius));

	// Gövde
	fillRect(ctx, cx + u(-0.56, radius), cy + u(0.1, radius), u(1.12, radius), u(0.52, radius));

	// Kubbe
	fillDome(ctx, cx, cy + u(0.14, radius), u(0.56, radius), u(0.5, radius));

	// Alem (kubbe tepesindeki ince çubuk)
	fillRect(ctx, cx - u(0.04, radius), cy + u(-0.6, radius), u(0.08, radius), u(0.12, radius));
	fillCircle(ctx, cx, cy - u(0.62, radius), u(0.07, radius));
}

/**
 * Mescit glifi — minaresiz, sivri kubbeli küçük yapı.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawMescit(ctx, cx, cy, radius, color) {
	// Gövde
	fillRect(ctx, cx + u(-0.44, radius), cy + u(0.18, radius), u(0.88, radius), u(0.44, radius));

	// Sivri kubbe
	ctx.beginPath();
	ctx.moveTo(cx - u(0.44, radius), cy + u(0.26, radius));
	ctx.quadraticCurveTo(cx - u(0.4, radius), cy + u(-0.48, radius), cx, cy + u(-0.6, radius));
	ctx.quadraticCurveTo(cx + u(0.4, radius), cy + u(-0.48, radius), cx + u(0.44, radius), cy + u(0.26, radius));
	ctx.closePath();
	ctx.fill();

	// Alem
	fillRect(ctx, cx - u(0.035, radius), cy + u(-0.78, radius), u(0.07, radius), u(0.2, radius));
}

/**
 * Hamam glifi — kubbeli gövde ve tepesinden çıkan buhar.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawHamam(ctx, cx, cy, radius, color) {
	// Gövde
	fillRect(ctx, cx + u(-0.62, radius), cy + u(0.3, radius), u(1.24, radius), u(0.32, radius));

	// Kubbe
	fillDome(ctx, cx, cy + u(0.34, radius), u(0.62, radius), u(0.42, radius));

	// Buhar (çizgi rengi glif rengidir)
	ctx.save();
	ctx.lineWidth = Math.max(0.9, radius * 0.14);
	ctx.lineCap = 'round';
	for (const offset of [-0.34, 0, 0.34]) {
		const x = cx + u(offset, radius);
		ctx.beginPath();
		ctx.moveTo(x, cy + u(-0.16, radius));
		ctx.quadraticCurveTo(x - u(0.12, radius), cy + u(-0.42, radius), x, cy + u(-0.66, radius));
		ctx.stroke();
	}
	ctx.restore();
}

/**
 * Bedesten glifi — geniş cephede üç kemerli kapalı çarşı.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawBedesten(ctx, cx, cy, radius, color) {
	// Çatı
	fillPolygon(ctx, [
		cx + u(-0.84, radius), cy + u(-0.08, radius),
		cx, cy + u(-0.62, radius),
		cx + u(0.84, radius), cy + u(-0.08, radius),
	]);

	// Gövde
	fillRect(ctx, cx + u(-0.84, radius), cy + u(-0.08, radius), u(1.68, radius), u(0.7, radius));

	// Üç kemer boşluğu
	for (const offset of [-0.46, 0, 0.46]) {
		cutArch(ctx, cx + u(offset, radius), cy + u(0.6, radius), u(0.17, radius), u(0.24, radius), color);
	}
}

/**
 * Han glifi — kervansaray: kare gövde ve geniş kemerli kapı.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawInn(ctx, cx, cy, radius, color) {
	// Gövde
	fillRect(ctx, cx + u(-0.66, radius), cy + u(-0.42, radius), u(1.32, radius), u(1.04, radius));

	// Taç
	fillRect(ctx, cx + u(-0.72, radius), cy + u(-0.56, radius), u(1.44, radius), u(0.16, radius));

	// Kapı
	cutArch(ctx, cx, cy + u(0.62, radius), u(0.26, radius), u(0.44, radius), color);
}

/**
 * Medrese glifi — sivri kemerli eğitim binası.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawMadrasa(ctx, cx, cy, radius, color) {
	// Gövde (düz çatılı)
	fillRect(ctx, cx + u(-0.62, radius), cy + u(-0.3, radius), u(1.24, radius), u(0.92, radius));

	// Çatı üstündeki alem
	fillRect(ctx, cx - u(0.04, radius), cy + u(-0.62, radius), u(0.08, radius), u(0.32, radius));
	fillCircle(ctx, cx, cy - u(0.66, radius), u(0.1, radius));

	// Sivri kemerli giriş
	cutArch(ctx, cx, cy + u(0.6, radius), u(0.24, radius), u(0.4, radius), color, true);
}

/**
 * Kütüphane glifi — açık kitap.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawLibrary(ctx, cx, cy, radius, color) {
	fillPolygon(ctx, [
		cx + u(-0.84, radius), cy + u(-0.42, radius),
		cx - u(0.08, radius), cy + u(-0.24, radius),
		cx - u(0.08, radius), cy + u(0.46, radius),
		cx + u(-0.84, radius), cy + u(0.28, radius),
	]);
	fillPolygon(ctx, [
		cx + u(0.84, radius), cy + u(-0.42, radius),
		cx + u(0.08, radius), cy + u(-0.24, radius),
		cx + u(0.08, radius), cy + u(0.46, radius),
		cx + u(0.84, radius), cy + u(0.28, radius),
	]);
}

/**
 * Eğitim yapısı glifi — öğrenci kepi.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawSchool(ctx, cx, cy, radius, color) {
	fillPolygon(ctx, [
		cx, cy + u(-0.52, radius),
		cx + u(0.84, radius), cy + u(-0.12, radius),
		cx, cy + u(0.28, radius),
		cx - u(0.84, radius), cy + u(-0.12, radius),
	]);
	fillRect(ctx, cx - u(0.34, radius), cy + u(0.14, radius), u(0.68, radius), u(0.36, radius));
}

/**
 * Türbe glifi — küçük kubbeli türbe ve hilâl tepeliği.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawTomb(ctx, cx, cy, radius, color) {
	// Gövde
	fillRect(ctx, cx + u(-0.52, radius), cy + u(0.16, radius), u(1.04, radius), u(0.46, radius));

	// Kubbe
	fillDome(ctx, cx, cy + u(0.2, radius), u(0.52, radius), u(0.46, radius));

	// Hilâl (dolu daire, içinden daire kesilerek)
	fillCircle(ctx, cx, cy - u(0.56, radius), u(0.26, radius));
	cutCircle(ctx, cx + u(0.12, radius), cy - u(0.48, radius), u(0.22, radius), color);
}

/**
 * Kale glifi — mazgallı sur ve iki burç.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawCastle(ctx, cx, cy, radius, color) {
	// Burçlar
	fillRect(ctx, cx + u(-0.86, radius), cy + u(-0.46, radius), u(0.26, radius), u(1.06, radius));
	fillRect(ctx, cx + u(0.6, radius), cy + u(-0.46, radius), u(0.26, radius), u(1.06, radius));

	// Sur
	fillRect(ctx, cx + u(-0.66, radius), cy + u(-0.24, radius), u(1.32, radius), u(0.84, radius));

	// Mazgallar (surun üstündeki boşluklar)
	for (const offset of [-0.44, -0.06, 0.32]) {
		cutRect(ctx, cx + u(offset, radius), cy + u(-0.24, radius), u(0.18, radius), u(0.2, radius), color);
	}
	for (const offset of [-0.82, 0.6]) {
		cutRect(ctx, cx + u(offset, radius), cy + u(-0.46, radius), u(0.18, radius), u(0.18, radius), color);
	}

	// Kapı
	cutArch(ctx, cx, cy + u(0.6, radius), u(0.16, radius), u(0.24, radius), color);
}

/**
 * Kule glifi — gövde, taş silueti ve mazgal.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawTower(ctx, cx, cy, radius, color) {
	fillPolygon(ctx, [
		cx + u(-0.46, radius), cy + u(0.62, radius),
		cx + u(-0.28, radius), cy + u(-0.5, radius),
		cx + u(0.28, radius), cy + u(-0.5, radius),
		cx + u(0.46, radius), cy + u(0.62, radius),
	]);
	fillRect(ctx, cx + u(-0.56, radius), cy + u(0.5, radius), u(1.12, radius), u(0.16, radius));
	cutRect(ctx, cx - u(0.16, radius), cy - u(0.3, radius), u(0.32, radius), u(0.24, radius), color);
}

/**
 * Saray glifi — gövde, kubbe ve bayrak.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawPalace(ctx, cx, cy, radius, color) {
	// Gövde
	fillRect(ctx, cx + u(-0.72, radius), cy + u(0.06, radius), u(1.44, radius), u(0.56, radius));

	// Kubbe
	fillDome(ctx, cx, cy + u(0.1, radius), u(0.42, radius), u(0.42, radius));

	// Direk ve bayrak
	strokeLine(ctx, cx, cy - u(0.36, radius), cx, cy - u(0.78, radius));
	fillPolygon(ctx, [
		cx, cy - u(0.78, radius),
		cx + u(0.42, radius), cy - u(0.66, radius),
		cx, cy - u(0.5, radius),
	]);
}

/**
 * Müze glifi — alınlıklı bina ve sütunlar.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawMuseum(ctx, cx, cy, radius, color) {
	// Alınlık
	fillPolygon(ctx, [
		cx + u(-0.84, radius), cy + u(0.02, radius),
		cx, cy - u(0.5, radius),
		cx + u(0.84, radius), cy + u(0.02, radius),
	]);

	// Gövde
	fillRect(ctx, cx + u(-0.84, radius), cy + u(0.02, radius), u(1.68, radius), u(0.6, radius));

	// Sütun arası boşluklar
	for (const offset of [-0.42, 0, 0.42]) {
		cutRect(ctx, cx + u(offset, radius) - u(0.08, radius), cy + u(0.14, radius), u(0.16, radius), u(0.44, radius), color);
	}
}

/**
 * Çarşı glifi — kurulmuş tezgâh.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawBazaar(ctx, cx, cy, radius, color) {
	// Tezgâh
	fillRect(ctx, cx + u(-0.78, radius), cy + u(0.12, radius), u(1.56, radius), u(0.5, radius));

	// Çadır
	fillPolygon(ctx, [
		cx + u(-0.84, radius), cy + u(0.12, radius),
		cx + u(-0.84, radius), cy + u(-0.24, radius),
		cx + u(-0.42, radius), cy + u(-0.52, radius),
		cx, cy + u(-0.24, radius),
		cx + u(0.42, radius), cy + u(-0.52, radius),
		cx + u(0.84, radius), cy + u(-0.24, radius),
		cx + u(0.84, radius), cy + u(0.12, radius),
	]);
}

/**
 * Ev glifi — eğik çatılı konut.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawHouse(ctx, cx, cy, radius, color) {
	// Gövde
	fillRect(ctx, cx + u(-0.5, radius), cy + u(0.06, radius), u(1.0, radius), u(0.56, radius));

	// Çatı
	fillPolygon(ctx, [
		cx + u(-0.76, radius), cy + u(0.06, radius),
		cx, cy + u(-0.54, radius),
		cx + u(0.76, radius), cy + u(0.06, radius),
	]);
}

/**
 * Kilise glifi — çatılı gövde ve haç.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawChurch(ctx, cx, cy, radius, color) {
	// Gövde
	fillRect(ctx, cx + u(-0.46, radius), cy + u(-0.06, radius), u(0.92, radius), u(0.68, radius));

	// Çatı
	fillPolygon(ctx, [
		cx + u(-0.62, radius), cy + u(-0.06, radius),
		cx, cy - u(0.64, radius),
		cx + u(0.62, radius), cy + u(-0.06, radius),
	]);

	// Haç
	fillRect(ctx, cx - u(0.07, radius), cy - u(0.92, radius), u(0.14, radius), u(0.34, radius));
	fillRect(ctx, cx - u(0.24, radius), cy - u(0.84, radius), u(0.48, radius), u(0.13, radius));
}

/**
 * Tekke / manastır glifi — kubbeli yapı ve tepesindeki ayrıntı.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawConvent(ctx, cx, cy, radius, color) {
	// Gövde
	fillRect(ctx, cx + u(-0.5, radius), cy + u(0.12, radius), u(1.0, radius), u(0.5, radius));

	// Kubbe
	fillDome(ctx, cx, cy + u(0.16, radius), u(0.5, radius), u(0.48, radius));

	// Alem
	fillRect(ctx, cx - u(0.05, radius), cy - u(0.56, radius), u(0.1, radius), u(0.2, radius));
	fillRect(ctx, cx - u(0.22, radius), cy - u(0.5, radius), u(0.44, radius), u(0.1, radius));
}

/**
 * Köy glifi — iki ev.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawVillage(ctx, cx, cy, radius, color) {
	fillPolygon(ctx, [
		cx + u(-0.86, radius), cy + u(0.12, radius),
		cx + u(-0.5, radius), cy + u(-0.4, radius),
		cx + u(-0.14, radius), cy + u(0.12, radius),
	]);
	fillRect(ctx, cx + u(-0.78, radius), cy + u(0.12, radius), u(0.56, radius), u(0.5, radius));

	fillPolygon(ctx, [
		cx + u(0.86, radius), cy + u(0.12, radius),
		cx + u(0.5, radius), cy + u(-0.4, radius),
		cx + u(0.14, radius), cy + u(0.12, radius),
	]);
	fillRect(ctx, cx + u(0.22, radius), cy + u(0.12, radius), u(0.56, radius), u(0.5, radius));
}

/**
 * Doğal alan glifi — ağaç.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} color
 */
function drawNatural(ctx, cx, cy, radius, color) {
	fillPolygon(ctx, [
		cx, cy - u(0.78, radius),
		cx + u(0.62, radius), cy + u(0.28, radius),
		cx - u(0.62, radius), cy + u(0.28, radius),
	]);
	fillRect(ctx, cx - u(0.12, radius), cy + u(0.28, radius), u(0.24, radius), u(0.36, radius));
}

/**
 * İşaretçi glifini çizer.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} kind `MarkerKind` değerlerinden biri
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {string} glyphColor
 * @param {string} [backgroundColor] siluetin içinden kesilecek renk
 */
export function paintMarkerIcon(ctx, kind, cx, cy, radius, glyphColor, backgroundColor = '#ffffff') {
	ctx.save();
	ctx.strokeStyle = glyphColor;
	ctx.fillStyle = glyphColor;
	ctx.lineWidth = Math.max(0.9, radius * 0.16);
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';

	switch (kind) {
		case MarkerKind.Mosque:
			drawMosque(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Mescit:
			drawMescit(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Hamam:
			drawHamam(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Bedesten:
			drawBedesten(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Library:
			drawLibrary(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Madrasa:
			drawMadrasa(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.School:
			drawSchool(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Tomb:
			drawTomb(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Church:
			drawChurch(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Convent:
			drawConvent(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Castle:
			drawCastle(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Tower:
			drawTower(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Palace:
			drawPalace(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Museum:
			drawMuseum(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Inn:
			drawInn(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Bazaar:
			drawBazaar(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.House:
			drawHouse(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Village:
			drawVillage(ctx, cx, cy, radius, backgroundColor);
			break;
		case MarkerKind.Natural:
			drawNatural(ctx, cx, cy, radius, backgroundColor);
			break;
		default:
			fillCircle(ctx, cx, cy, radius * 0.4);
			break;
	}

	ctx.restore();
}
