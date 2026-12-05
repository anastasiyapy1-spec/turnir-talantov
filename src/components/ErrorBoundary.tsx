import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, Trophy } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App crashed:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
          <div className="card w-full max-w-sm p-6 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100">
              <Trophy className="h-7 w-7 text-amber-700" />
            </div>
            <h1 className="text-xl font-semibold text-stone-900">Что-то пошло не так</h1>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              Произошла непредвиденная ошибка. Перезагрузите приложение, чтобы продолжить.
            </p>
            <button onClick={() => window.location.reload()} className="btn-primary mt-5 w-full">
              <RefreshCw className="h-4 w-4" />
              Перезагрузить
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
