import { NotFoundMessage } from '../components/not-found-message';
import { PlainPage } from '../components/plain-page';

export default function NotFound() {
  return (
    <PlainPage>
      <NotFoundMessage />
    </PlainPage>
  );
}
