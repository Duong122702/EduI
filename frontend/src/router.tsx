import {
  createBrowserRouter,
  Navigate,
  Outlet,
  useLocation,
} from 'react-router-dom';
import { MainLayout } from './layouts/MainLayout';
import Home from './pages/Home';
import { useAuthStore, type UserRole } from './store/authStore';
import Auth from './pages/Auth/Auth';
import DashBoardLayout from './layouts/DashBoardLayout';
import QuestionBank from './pages/Teacher/QuestionBank';
import { ExamRoom } from './pages/Teacher/ExamRoom';
import { Rooms } from './pages/Teacher/Rooms';
import { RoomDetail } from './pages/Teacher/RoomDetail';
import Overview from './pages/Dashboard/Overview';
import { useSessionCheck } from './hooks/Auth/useSessionCheck';
import { JoinRoom } from './pages/Student/JoinRoom';
import { TakeExam } from './pages/Student/TakeExam';
import { redirectTarget, type AuthRedirectState } from './utils/authRedirect';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[]; // Danh sách role được phép truy cập
}

const ProtectedRoute = ({ allowedRoles }: ProtectedRouteProps) => {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const role = useAuthStore((state) => state.user?.role);
  const location = useLocation();
  // Trạng thái lưu ở trình duyệt có thể đã cũ: xác thực lại phiên với server
  useSessionCheck(isAuthenticated);

  if (!isAuthenticated) {
    // Nhớ trang đang mở (vd. link vào phòng thi giáo viên gửi) để đăng nhập xong quay lại.
    const from: AuthRedirectState = {
      from: location.pathname + location.search,
    };
    return <Navigate to="/auth" replace state={from} />;
  }
  if (allowedRoles && (!role || !allowedRoles.includes(role))) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
};
const PublicOnlyRoute = () => {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const location = useLocation();

  if (isAuthenticated) {
    // Đã đăng nhập rồi mà cố vào /auth -> về trang định mở trước đó, hoặc /dashboard
    return <Navigate to={redirectTarget(location.state)} replace />;
  }

  return <Outlet />;
};
export const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />, // Layout bọc ngoài
    // errorElement: <NotFound />, // Tự động hiển thị trang này nếu URL sai hoặc code lỗi
    children: [
      {
        // Trang chủ và /auth chỉ dành cho khách: đã đăng nhập thì vào thẳng /dashboard
        element: <PublicOnlyRoute />,
        children: [
          {
            index: true,
            element: <Home />,
          },
          {
            path: 'auth',
            element: <Auth />,
          },
        ],
      },
    ],
  },
  {
    element: <ProtectedRoute />, // Sử dụng ProtectedRoute làm wrapper
    children: [
      {
        path: 'dashboard',
        element: <DashBoardLayout />,
        children: [
          {
            index: true,
            element: <Overview />,
          },
          // các Route dành cho Giảng viên (TEACHER)
          {
            path: 'exams', // Khớp với NavItem to="/dashboard/exams"
            element: <ExamRoom />,
          },
          {
            path: 'rooms', // Khớp với NavItem to="/dashboard/rooms"
            element: <Rooms />,
          },
          {
            path: 'rooms/:roomId',
            element: <RoomDetail />,
          },
          {
            path: 'questions', // Khớp với NavItem to="/dashboard/questions"
            element: <QuestionBank />,
          },
          {
            path: 'students', // Khớp với NavItem to="/dashboard/students"
            //element: <StudentList />,
          },
          {
            path: 'results', // Khớp với NavItem to="/dashboard/results"
            //element: <ResultsOverview />,
          },

          // Các Route dành cho Học viên (STUDENT)
          {
            element: <ProtectedRoute allowedRoles={['student']} />,
            children: [
              { path: 'join', element: <JoinRoom /> },
              { path: 'join/:roomCode', element: <JoinRoom /> },
            ],
          },
          {
            path: 'schedule', // Khớp với NavItem to="/dashboard/schedule"
            //element: <ClassSchedule />,
          },
          {
            path: 'practice', // Khớp với NavItem to="/dashboard/practice"
            //element: <PracticeBank />,
          },
          {
            path: 'history', // Khớp với NavItem to="/dashboard/history"
            //element: <ExamHistory />,
          },
          {
            path: 'profile',
            //element: <Profile />,
          },
        ],
      },
      {
        // Màn hình làm bài: toàn trang, không có sidebar
        element: <ProtectedRoute allowedRoles={['student']} />,
        children: [{ path: 'exam/:submissionId', element: <TakeExam /> }],
      },
    ],
  },
]);
