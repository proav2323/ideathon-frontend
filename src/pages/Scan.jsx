import { useParams } from 'react-router-dom';
import Scanner from '../components/Scanner.jsx';

export default function Scan() {
  const { id } = useParams();
  return (
    <div className="page-scene page-scene--scan">
      <div className="page-bg page-bg--scanner" />
      <div className="page-bg-shade page-bg-shade--soft" />
      <div className="wrap page-inner">
        <Scanner id={id} />
      </div>
    </div>
  );
}
