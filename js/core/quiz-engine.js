/**
 * Quiz puanlama motoru.
 *
 * C++ karşılığı: `src/core/service/QuizEngine.{hpp,cpp}`
 */

/**
 * @typedef {object} Question
 * @property {number} id
 * @property {string} prompt
 * @property {string[]} options
 * @property {number} answerIndex
 * @property {string} explanation
 * @property {string} placeSlug
 * @property {string} eraSlug
 * @property {number} order
 */

/**
 * @typedef {object} QuizResult
 * @property {number} correct
 * @property {number} total
 * @property {number} percent
 */

/**
 * @param {Question[]} questions
 * @param {number[]} answers her soru için seçilen seçenek indeksi; cevaplanmayanlar -1
 * @returns {QuizResult}
 */
export function evaluate(questions, answers) {
	let correct = 0;
	const total = questions.length;

	for (let i = 0; i < questions.length; i += 1) {
		const question = questions[i];
		if (question.answerIndex < 0 || question.answerIndex >= question.options.length) {
			continue;
		}
		if (i >= answers.length) {
			continue;
		}
		if (answers[i] === question.answerIndex) {
			correct += 1;
		}
	}

	const percent = total > 0 ? (100 * correct) / total : 0;
	return { correct, total, percent };
}
