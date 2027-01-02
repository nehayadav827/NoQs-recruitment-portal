import { api, USE_GAS } from './client';
import { call } from './gasClient';
import type { Feedback, Question, QuestionCategory } from '../types/api';

export function listQuestions(interviewId: string, token: string): Promise<Question[]> {
  if (USE_GAS) {
    return call<Question[]>('questions.list', { interviewId }).catch(() => []);
  }
  return api<Question[]>(`/interviews/${interviewId}/questions`, {}, token);
}

export function addQuestion(
  interviewId: string,
  category: QuestionCategory,
  text: string,
  token: string,
): Promise<Question> {
  if (USE_GAS) {
    return call<Question>('questions.add', { interviewId, category, text });
  }
  return api<Question>(
    `/interviews/${interviewId}/questions`,
    { method: 'POST', body: JSON.stringify({ category, text }) },
    token,
  );
}

export function generateQuestions(interviewId: string, token: string): Promise<Question[]> {
  if (USE_GAS) {
    return call<Question[]>('questions.generate', { interviewId });
  }
  return api<Question[]>(`/interviews/${interviewId}/questions/generate`, { method: 'POST' }, token);
}

export function toggleQuestionCompleted(
  questionId: string,
  completed: boolean,
  token: string,
): Promise<Question> {
  if (USE_GAS) {
    return call<Question>('questions.update', { id: questionId, completed });
  }
  return api<Question>(
    `/questions/${questionId}`,
    { method: 'PATCH', body: JSON.stringify({ completed }) },
    token,
  );
}

export function submitFeedback(
  interviewId: string,
  payload: Feedback,
  token: string,
): Promise<Feedback> {
  if (USE_GAS) {
    return call<Feedback>('feedback.submit', { interviewId, ...payload });
  }
  return api<Feedback>(
    `/interviews/${interviewId}/feedback`,
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export function getFeedback(interviewId: string, token: string): Promise<Feedback> {
  if (USE_GAS) {
    return call<Feedback>('feedback.get', { interviewId });
  }
  return api<Feedback>(`/interviews/${interviewId}/feedback`, {}, token);
}
