from __future__ import annotations

import os
import threading
import time


class Followed:
    """A view written by a run of errand, maybe on another machine: named to errand again as it grows, at most every `pause` seconds, so
    that what changed comes back to the machine one looks from. The journal comes last, after the files it names."""

    def __init__( self, name, pause = 2.0 ):
        self.name   = name                                # names the view to errand
        self.pause  = pause
        self.last   = float( "-inf" )
        self.timer  = None
        self.lock   = threading.Lock()

    @classmethod
    def by_errand( cls, path, title, page = True ) -> Followed | None:
        """None out of a run of errand, or where its Python part is not installed"""
        if not os.environ.get( "ERRAND_STEPS" ):              # where a run says its steps and its views
            return None
        try:
            import errand
            opened = dict( open = errand.Static( "index.html" ) ) if page else { }
        except ( ImportError, AttributeError ):
            return None
        return cls( lambda: errand.view( str( path.absolute() ), title = title, last = "view.jsonl", **opened ) )

    def grown( self ):
        with self.lock:
            if self.timer:
                return
            wait = self.last + self.pause - time.monotonic()
            if wait > 0:                                  # said a moment ago: once more when the pause is over
                self.timer = threading.Timer( wait, self._say )
                self.timer.daemon = True
                self.timer.start()
                return
        self._say()

    def ended( self ):
        with self.lock:
            if self.timer:
                self.timer.cancel()
        self._say()

    def _say( self ):
        with self.lock:
            self.timer, self.last = None, time.monotonic()
        self.name()
