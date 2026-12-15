import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { RecoilRoot } from 'recoil';
import { queryClient } from './queryClient';

import SnackbarProvider from 'react-simple-snackbar';
import './index.css';

import reportWebVitals from './reportWebVitals';
import Router from './router';
import { DomainProvider } from './contexts/DomainContext';
import { startInstallPromptCapture } from './components/homeScreenGuide/installPrompt';

// 브라우저의 설치 이벤트는 페이지를 열자마자 오므로 화면을 그리기 전에 받기 시작한다.
startInstallPromptCapture();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <DomainProvider>
      <RecoilRoot>
        <QueryClientProvider client={queryClient}>
          <SnackbarProvider>
            <Router />
          </SnackbarProvider>
        </QueryClientProvider>
      </RecoilRoot>
    </DomainProvider>
  </React.StrictMode>,
);

reportWebVitals();
