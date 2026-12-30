/**
 * Quiz puanlama testleri.
 *
 * C++ karşılığı: `tests/unit/tst_quizengine.cpp`
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { evaluate } from '../../js/core/quiz-engine.js';

const questions = [
	{ prompt: 'A', options: ['x', 'y'], answerIndex: 0 },
	{ prompt: 'B', options: ['x', 'y'], answerIndex: 1 },
	{ prompt: 'C', options: ['x', 'y', 'z'], answerIndex: 2 },
];

test('doğru cevaplar puanlanır', () => {
	const result = evaluate(questions, [0, 1, 2]);
	assert.equal(result.correct, 3);
	assert.equal(result.total, 3);
	assert.equal(result.percent, 100);
});

test('yanlış cevaplar puanlanmaz', () => {
	const result = evaluate(questions, [1, 0, 0]);
	assert.equal(result.correct, 0);
	assert.equal(result.total, 3);
	assert.equal(result.percent, 0);
});

test('cevaplanmayan sorular doğru sayılmaz', () => {
	const result = evaluate(questions, [0, -1, 2]);
	assert.equal(result.correct, 2);
	assert.equal(result.total, 3);
});

test('eksik cevap dizisi güvenli biçimde işlenir', () => {
	const result = evaluate(questions, [0]);
	assert.equal(result.correct, 1);
	assert.equal(result.total, 3);
});

test('geçersiz doğru cevap indeksi atlanır', () => {
	const broken = [
		{ prompt: 'A', options: ['x'], answerIndex: -1 },
		{ prompt: 'B', options: ['x'], answerIndex: 5 },
	];
	const result = evaluate(broken, [0, 0]);
	assert.equal(result.correct, 0);
	assert.equal(result.total, 2);
});

test('soru yoksa yüzde sıfırdır', () => {
	const result = evaluate([], []);
	assert.equal(result.correct, 0);
	assert.equal(result.total, 0);
	assert.equal(result.percent, 0);
});
