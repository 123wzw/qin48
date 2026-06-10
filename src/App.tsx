import React from 'react'
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { ProjectList } from '@/components/preview/ProjectList'
import { Editor } from '@/components/preview/Editor'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<ProjectList />} />
        <Route path="/editor/:projectId" element={<EditorPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

function EditorPage() {
  const { projectId } = useParams<{ projectId: string }>()
  
  if (!projectId) {
    return <Navigate to="/" replace />
  }
  
  return <Editor projectId={projectId} />
}

export default App
