import axiosClient from '../config/axiosClient';
import type { ApiResponse } from '@/schemas/response/apiResponse';
import type {
  AnswerItem,
  JoinRoomResult,
  RoomLookup,
  SaveAnswersResult,
  Submission,
  ViolationResult,
  ViolationType,
} from '@/Models/studentExam.model';

const roomPath = (roomCode: string) =>
  `/student/rooms/${encodeURIComponent(roomCode)}`;

export const lookupRoomApi = async (roomCode: string) =>
  await axiosClient.get<ApiResponse<RoomLookup>>(roomPath(roomCode));

export const joinRoomApi = async (roomCode: string, password?: string) =>
  await axiosClient.post<ApiResponse<JoinRoomResult>>(
    `${roomPath(roomCode)}/join`,
    { password: password || null }
  );

export const getSubmissionApi = async (submissionId: string) =>
  await axiosClient.get<ApiResponse<Submission>>(
    `/student/submissions/${submissionId}`
  );

export const saveAnswersApi = async (
  submissionId: string,
  answers: AnswerItem[]
) =>
  await axiosClient.put<ApiResponse<SaveAnswersResult>>(
    `/student/submissions/${submissionId}/answers`,
    { answers }
  );

export const submitExamApi = async (
  submissionId: string,
  answers: AnswerItem[]
) =>
  await axiosClient.post<ApiResponse<Submission>>(
    `/student/submissions/${submissionId}/submit`,
    { answers }
  );

export const reportViolationApi = async (
  submissionId: string,
  type: ViolationType,
  answers: AnswerItem[]
) =>
  await axiosClient.post<ApiResponse<ViolationResult>>(
    `/student/submissions/${submissionId}/violations`,
    { type, answers }
  );
