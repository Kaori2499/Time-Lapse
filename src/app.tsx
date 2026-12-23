import { RecordingSession } from "@/components/recording-session";

export const App = function App() {
  return (
    <div className="bg-background text-foreground flex h-full flex-col p-3">
      <RecordingSession.Provider>
        <RecordingSession.Fields>
          <RecordingSession.Switch />
          <RecordingSession.Times />
          <RecordingSession.Size />
          {/* <RecordingSession.Quality /> */}
        </RecordingSession.Fields>
        <RecordingSession.Clear />
        <RecordingSession.Export />
      </RecordingSession.Provider>
    </div>
  );
};
