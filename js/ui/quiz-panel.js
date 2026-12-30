/**
 * Eğitim modülü — quiz penceresi.
 *
 * C++ karşılığı: `src/ui/QuizDialog.{hpp,cpp}`
 */

import { EventEmitter } from '../core/event-emitter.js';
import { evaluate } from '../core/quiz-engine.js';
import { el } from './dom.js';

export class QuizPanel extends EventEmitter {
	/**
	 * @param {HTMLDialogElement} dialog
	 */
	constructor(dialog) {
		super();
		this._dialog = dialog;
		this._questions = [];

		this._intro = el('p', {
			class: 'quiz__intro',
			text:
				'Aşağıdaki sorular Kıbrıs\'taki kültürel mekânlar ve dönemler hakkındaki ' +
				'farkındalığınızı ölçmek içindir. Sonuç yalnızca bu bilgisayarda saklanır.',
		});

		this._questionsHost = el('div', { class: 'quiz__questions' });
		this._status = el('p', { class: 'quiz__status', text: '' });

		this._submitButton = el('button', {
			class: 'primary-button',
			text: 'Bitir ve Değerlendir',
			attrs: { type: 'button' },
		});
		this._submitButton.addEventListener('click', () => this.finish());

		this._closeButton = el('button', {
			class: 'secondary-button',
			text: 'Kapat',
			attrs: { type: 'button' },
		});
		this._closeButton.addEventListener('click', () => this._dialog.close());

		const actions = el('div', { class: 'quiz__actions' });
		actions.append(this._submitButton, this._closeButton);

		this._dialog.append(el('div', { class: 'quiz__inner' }, [this._intro, this._questionsHost, this._status, actions]));
	}

	/**
	 * @param {import('../core/quiz-engine.js').Question[]} questions
	 */
	setQuestions(questions) {
		this._questions = questions ?? [];
		this._questionsHost.innerHTML = '';
		this._status.textContent = '';

		this._questions.forEach((question, index) => {
			const fieldset = el('fieldset', { class: 'quiz__question' });
			const legend = el('legend', { text: `${index + 1}. ${question.prompt}` });
			fieldset.append(legend);

			question.options.forEach((option, optionIndex) => {
				const inputId = `quiz-${index}-${optionIndex}`;
				const input = el('input', { attrs: { type: 'radio', name: `quiz-${index}`, id: inputId } });
				input.value = String(optionIndex);

				const label = el('label', { class: 'quiz__option' });
				label.setAttribute('for', inputId);
				label.append(input, document.createTextNode(option));

				fieldset.append(label);
			});

			this._questionsHost.append(fieldset);
		});
	}

	/**
	 * @returns {number[]}
	 */
	_collectAnswers() {
		return this._questions.map((_question, index) => {
			const checked = this._questionsHost.querySelector(`input[name="quiz-${index}"]:checked`);
			return checked ? Number(checked.value) : -1;
		});
	}

	/**
	 * Soruları değerlendirir ve sonucu bildirir.
	 *
	 * @returns {{correct: number, total: number, percent: number}|null}
	 */
	finish() {
		const answers = this._collectAnswers();
		const result = evaluate(this._questions, answers);
		this._status.textContent = `Doğru: ${result.correct} / ${result.total} (${result.percent.toFixed(1)}%)`;
		this.emit('finished', result);
		return result;
	}

	/**
	 * Pencereleri açar.
	 *
	 * @param {import('../core/quiz-engine.js').Question[]} questions
	 */
	open(questions) {
		this.setQuestions(questions);
		this._status.textContent = '';
		if (typeof this._dialog.showModal === 'function') {
			this._dialog.showModal();
		} else {
			this._dialog.setAttribute('open', 'open');
		}
	}
}
