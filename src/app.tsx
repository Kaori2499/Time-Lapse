import { RecordingSession } from "@/components/recording-session";

export const App = function App() {
  return (
    <div className="bg-background text-foreground flex h-full flex-col p-3">
      <RecordingSession.Provider>
        <RecordingSession.Fields>
          <RecordingSession.Switch />
          <RecordingSession.Times />
        </RecordingSession.Fields>
        <div className="mt-3">
          <RecordingSession.Export />
        </div>
      </RecordingSession.Provider>
    </div>
  );
};
