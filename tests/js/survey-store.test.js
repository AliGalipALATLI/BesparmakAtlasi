/**
 * Farkındalık ölçümü deposu testleri.
 *
 * C++ karşılığı: `tests/unit/tst_sqlitestore.cpp` (survey_entries bölümü)
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { SurveyStore, MemoryStorage } from '../../js/data/survey-store.js';

test('kayıt saklanır ve okunur', () => {
	const store = new SurveyStore(new MemoryStorage());
	const added = store.addSurveyEntry({
		sessionId: 'abc',
		usedApp: true,
		correctCount: 3,
		totalCount: 6,
		schoolLevel: '',
		createdAt: '2026-12-15T12:00:00',
	});
	assert.equal(added, true);

	const entries = store.surveyEntries();
	assert.equal(entries.length, 1);
	assert.equal(entries[0].correctCount, 3);
	assert.equal(entries[0].totalCount, 6);
	assert.equal(entries[0].usedApp, true);
});

test('boş depoda uyarı raporu üretilir', () => {
	const store = new SurveyStore(new MemoryStorage());
	assert.match(store.buildReport(), /henüz anket\/quiz kaydı yok/);
});

test('rapor grupları ortalama doğrulukla listeler', () => {
	const store = new SurveyStore(new MemoryStorage());
	store.addSurveyEntry({ sessionId: 'a', usedApp: true, correctCount: 3, totalCount: 6, createdAt: '2026-01-01' });
	store.addSurveyEntry({ sessionId: 'b', usedApp: true, correctCount: 6, totalCount: 6, createdAt: '2026-01-02' });
	store.addSurveyEntry({ sessionId: 'c', usedApp: false, correctCount: 0, totalCount: 6, createdAt: '2026-01-03' });

	const report = store.buildReport();
	assert.match(report, /Kayıt sayısı: 3/);
	assert.match(report, /Uygulamayı kullanan grup: 2 kişi, ortalama 75\.0%/);
	assert.match(report, /Uygulamayı kullanmayan grup: 1 kişi, ortalama 0\.0%/);
});

test('CSV çıktısı başlık satırı ve kayıt içerir', () => {
	const store = new SurveyStore(new MemoryStorage());
	store.addSurveyEntry({
		sessionId: 'session-1',
		usedApp: true,
		correctCount: 3,
		totalCount: 6,
		schoolLevel: '',
		createdAt: '2026-12-15T12:00:00',
	});

	const csv = store.toCsv();
	const lines = csv.trim().split('\n');
	assert.equal(lines[0], 'session_id,used_app,correct_count,total_count,school_level,created_at');
	assert.equal(lines[1], 'session-1,1,3,6,,2026-12-15T12:00:00');
});

test('depolama olmadan kayıt başarısızdır', () => {
	const store = new SurveyStore(null);
	assert.equal(store.addSurveyEntry({ sessionId: 'x', usedApp: true, correctCount: 1, totalCount: 1 }), false);
	assert.deepEqual(store.surveyEntries(), []);
});
